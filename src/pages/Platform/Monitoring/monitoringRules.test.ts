import { describe, expect, it } from 'vitest';
import { platformProcesses } from '../../../test/platformFixtures';
import {
  attentionItems,
  companyRowActions,
  formatCountdown,
  formatRate,
  isPausedRun,
  matchesModule,
  moduleOptions,
  pauseSchema,
  rateTone,
  sloByModule,
  toPauseBody,
  traceIdError,
} from './monitoringRules';

const future = () => {
  const d = new Date(Date.now() + 3_600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

describe('pausa: las mismas reglas que el back', () => {
  const valid = { reason: 'Proveedor caído, se revisa', publicMessage: '', until: '' };

  it('motivo de 10 a 300 caracteres, sin contar los espacios de los bordes', () => {
    expect(pauseSchema.safeParse({ ...valid, reason: '  corto    ' }).success).toBe(false);
    expect(pauseSchema.safeParse({ ...valid, reason: 'x'.repeat(10) }).success).toBe(true);
    expect(pauseSchema.safeParse({ ...valid, reason: 'x'.repeat(300) }).success).toBe(true);
    expect(pauseSchema.safeParse({ ...valid, reason: 'x'.repeat(301) }).success).toBe(false);
  });

  it('mensaje público de hasta 200 y vencimiento sólo futuro', () => {
    expect(pauseSchema.safeParse({ ...valid, publicMessage: 'x'.repeat(200) }).success).toBe(true);
    expect(pauseSchema.safeParse({ ...valid, publicMessage: 'x'.repeat(201) }).success).toBe(false);
    expect(pauseSchema.safeParse({ ...valid, until: '2020-01-01T10:00' }).success).toBe(false);
    expect(pauseSchema.safeParse({ ...valid, until: 'cualquiera' }).success).toBe(false);
    expect(pauseSchema.safeParse({ ...valid, until: future() }).success).toBe(true);
  });

  it('el cuerpo sólo lleva lo que tiene valor', () => {
    expect(toPauseBody({ reason: 'Proveedor caído', publicMessage: '', until: '' })).toEqual({
      reason: 'Proveedor caído',
    });
    const until = future();
    expect(toPauseBody({ reason: 'Proveedor caído', publicMessage: 'Lo revisamos', until }, 'c1')).toEqual({
      reason: 'Proveedor caído',
      publicMessage: 'Lo revisamos',
      until: new Date(until).toISOString(),
      distributorId: 'c1',
    });
  });
});

describe('indicadores', () => {
  it('formatRate: porcentaje con hasta 2 decimales; sin dato, guion', () => {
    expect(formatRate(0.9967)).toBe('99,67 %');
    expect(formatRate(1)).toBe('100 %');
    expect(formatRate(0)).toBe('0 %');
    expect(formatRate(null)).toBe('—');
  });

  it('rateTone: cumple, cerca o lejos del objetivo', () => {
    expect(rateTone(0.99, 0.99)).toBe('success');
    expect(rateTone(0.95, 0.99)).toBe('warn');
    expect(rateTone(0.5, 0.99)).toBe('danger');
    expect(rateTone(null, 0.99)).toBe('neutral');
  });

  it('formatCountdown: lo que falta; vencida o sin hora, nada', () => {
    const now = Date.parse('2026-12-02T12:00:00.000Z');
    expect(formatCountdown('2026-12-02T12:00:45.000Z', now)).toBe('en 45 s');
    expect(formatCountdown('2026-12-02T12:03:00.000Z', now)).toBe('en 3 min');
    expect(formatCountdown('2026-12-02T14:00:00.000Z', now)).toBe('en 2 h');
    expect(formatCountdown('2026-12-02T11:59:00.000Z', now)).toBeNull();
    expect(formatCountdown(null, now)).toBeNull();
  });
});

describe('acciones por fila de la matriz', () => {
  const process = { manualRun: 'empresa' as const, pausable: true, perCompany: true, paused: false };
  const row = { state: 'ok' as const, pause: null, moduleEnabled: true, circuitOpenUntil: null };

  it('una empresa al día se puede reintentar y pausar', () => {
    expect(companyRowActions(row, process)).toEqual({
      retry: true,
      retryBlocked: undefined,
      pause: true,
      resume: false,
      resetCircuit: false,
    });
  });

  it('en pausa: se reanuda, no se vuelve a pausar y el reintento queda bloqueado con el motivo', () => {
    const actions = companyRowActions(
      { ...row, state: 'paused', pause: { reason: 'x', publicMessage: null, until: null } },
      process,
    );
    expect(actions).toMatchObject({ pause: false, resume: true });
    expect(actions.retryBlocked).toContain('en pausa');
  });

  it('con el proceso entero en pausa o sin el módulo, el reintento dice por qué no', () => {
    expect(companyRowActions(row, { ...process, paused: true }).retryBlocked).toContain('El proceso está en pausa');
    expect(companyRowActions({ ...row, moduleEnabled: false }, process).retryBlocked).toContain('módulo');
  });

  it('pausa automática: se puede cerrar el cortacircuito', () => {
    expect(companyRowActions({ ...row, state: 'circuit_open' }, process).resetCircuit).toBe(true);
    expect(companyRowActions({ ...row, circuitOpenUntil: '2026-12-02T12:00:00.000Z' }, process).resetCircuit).toBe(
      true,
    );
  });

  it('un proceso que no se corre por empresa ni se pausa no ofrece esas acciones', () => {
    expect(
      companyRowActions(row, { manualRun: 'global', pausable: false, perCompany: true, paused: false }),
    ).toMatchObject({
      retry: false,
      pause: false,
    });
  });
});

describe('resumen', () => {
  it('attentionItems ordena por gravedad y no cuenta como alerta un proceso en pausa', () => {
    const data = platformProcesses().items;
    const paused = { ...data[1], paused: true };
    expect(attentionItems([data[0], paused]).map((i) => i.kind)).toEqual(['budget', 'paused']);
    expect(attentionItems([{ ...data[0], pausedCompanies: 2, openCircuits: 1 }, data[1]]).map((i) => i.kind)).toEqual([
      'alert',
      'circuit',
      'budget',
      'pausedCompanies',
    ]);
  });

  it('sloByModule promedia los procesos con dato y junta los sin módulo en «Núcleo»', () => {
    const [m1, core] = sloByModule(platformProcesses().items);
    expect(m1).toMatchObject({ module: 'M1', processes: 1, success: 1, punctuality: 1 });
    expect(core).toMatchObject({ module: 'Núcleo', processes: 1, success: 0.5, punctuality: null });
    expect(core.worst?.process).toBe('stock_low_alert');
  });

  it('filtro por módulo', () => {
    const data = platformProcesses().items;
    expect(moduleOptions(data).map((o) => o.value)).toEqual(['', 'core', 'M1']);
    expect(matchesModule(data[0], '')).toBe(true);
    expect(matchesModule(data[0], 'M1')).toBe(true);
    expect(matchesModule(data[1], 'M1')).toBe(false);
    expect(matchesModule(data[1], 'core')).toBe(true);
  });
});

describe('corridas y trazas', () => {
  it('una corrida salteada por pausa se distingue de la salteada por otra instancia', () => {
    expect(isPausedRun({ status: 'skipped', counters: { paused: 1 } })).toBe(true);
    expect(isPausedRun({ status: 'skipped', counters: {} })).toBe(false);
    expect(isPausedRun({ status: 'ok', counters: { paused: 1 } })).toBe(false);
  });

  it('traceIdError valida el formato que acepta el back', () => {
    expect(traceIdError('')).toBeUndefined();
    expect(traceIdError('c-prueba_1')).toBeUndefined();
    expect(traceIdError('con espacios')).toBeDefined();
    expect(traceIdError('x'.repeat(65))).toBeDefined();
  });
});
