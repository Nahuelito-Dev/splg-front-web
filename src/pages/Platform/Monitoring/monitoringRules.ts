import { z } from 'zod';
import type { PauseProcessBody, PlatformProcessV3, ProcessCompanyRow, ProcessRun } from '../../../services/api/types';
import { PROCESS_HEALTH, type Label } from '../../../utils/statusLabels';

/** Las mismas reglas que `PauseProcessDto` del back. */
export const PAUSE_REASON_MIN = 10;
export const PAUSE_REASON_MAX = 300;
export const PAUSE_MESSAGE_MAX = 200;

/** `AAAA-MM-DDTHH:mm` (lo que da un `datetime-local`), en la hora del navegador. */
const parseLocal = (value: string): Date => new Date(value);

export const pauseSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(PAUSE_REASON_MIN, `El motivo tiene que tener al menos ${PAUSE_REASON_MIN} caracteres`)
    .max(PAUSE_REASON_MAX, `El motivo no puede tener más de ${PAUSE_REASON_MAX} caracteres`),
  publicMessage: z
    .string()
    .trim()
    .max(PAUSE_MESSAGE_MAX, `El mensaje no puede tener más de ${PAUSE_MESSAGE_MAX} caracteres`),
  until: z
    .string()
    .refine((v) => v === '' || !Number.isNaN(parseLocal(v).getTime()), 'Fecha y hora inválidas')
    .refine((v) => v === '' || parseLocal(v).getTime() > Date.now(), 'El vencimiento tiene que ser futuro'),
});

export type PauseInput = z.input<typeof pauseSchema>;
export type PauseValues = z.output<typeof pauseSchema>;

/** El cuerpo de `PUT …/pause`: sólo los campos que aceptan valor (la API rechaza cualquier campo de más). */
export const toPauseBody = (values: PauseValues, distributorId?: string): PauseProcessBody => ({
  reason: values.reason,
  ...(values.publicMessage ? { publicMessage: values.publicMessage } : {}),
  ...(values.until ? { until: parseLocal(values.until).toISOString() } : {}),
  ...(distributorId ? { distributorId } : {}),
});

/** 0,9967 → «99,67 %»; sin dato, un guion (nunca 0). */
export const formatRate = (value: number | null | undefined): string => {
  if (value === null || value === undefined) return '—';
  const percent = Math.round(value * 10_000) / 100;
  return `${percent.toLocaleString('es-AR', { maximumFractionDigits: 2 })} %`;
};

/** Cómo viene un indicador contra su objetivo: cumple, cerca (hasta 5 puntos abajo) o lejos. */
export type RateTone = 'success' | 'warn' | 'danger' | 'neutral';

export const rateTone = (value: number | null | undefined, target: number): RateTone => {
  if (value === null || value === undefined) return 'neutral';
  if (value >= target) return 'success';
  return value >= target - 0.05 ? 'warn' : 'danger';
};

/** Cuánto falta para una hora: «en 45 s», «en 3 min», «en 2 h»; vencida, `null`. */
export const formatCountdown = (until: string | null | undefined, now: number): string | null => {
  if (!until) return null;
  const ms = new Date(until).getTime() - now;
  if (Number.isNaN(ms) || ms <= 0) return null;
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 60) return `en ${seconds} s`;
  const minutes = Math.ceil(seconds / 60);
  return minutes < 60 ? `en ${minutes} min` : `en ${Math.ceil(minutes / 60)} h`;
};

/** Qué se puede hacer con una fila de la matriz por empresa. */
export interface CompanyRowActions {
  retry: boolean;
  /** Por qué no se puede reintentar (para el botón bloqueado); `undefined` si se puede o no aplica. */
  retryBlocked?: string;
  pause: boolean;
  resume: boolean;
  resetCircuit: boolean;
}

export const companyRowActions = (
  row: Pick<ProcessCompanyRow, 'state' | 'pause' | 'moduleEnabled' | 'circuitOpenUntil'>,
  process: { manualRun: PlatformProcessV3['manualRun']; pausable: boolean; perCompany: boolean; paused: boolean },
): CompanyRowActions => {
  const canRetry = process.manualRun === 'empresa';
  const retryBlocked = !canRetry
    ? undefined
    : process.paused
      ? 'El proceso está en pausa: reanudalo primero'
      : row.pause
        ? 'La empresa está en pausa: reanudala primero'
        : row.moduleEnabled === false
          ? 'La empresa no tiene habilitado el módulo de este proceso'
          : undefined;
  return {
    retry: canRetry,
    retryBlocked,
    pause: process.pausable && process.perCompany && !row.pause,
    resume: Boolean(row.pause),
    resetCircuit: row.state === 'circuit_open' || Boolean(row.circuitOpenUntil),
  };
};

/** La salud de un proceso para el listado: la pausa manda sobre el atraso. */
export const processHealthLabel = (process: Pick<PlatformProcessV3, 'paused' | 'alerts' | 'health'>): Label | null => {
  if (process.paused) return { text: 'En pausa', tone: 'warn' };
  if (process.alerts > 0) return { text: 'Necesita atención', tone: 'danger' };
  return null;
};

export type AttentionKind = 'alert' | 'circuit' | 'paused' | 'pausedCompanies' | 'budget';

export interface AttentionItem {
  key: string;
  process: PlatformProcessV3['process'];
  title: string;
  kind: AttentionKind;
  text: string;
  tone: Label['tone'];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Cada estado de salud que pide atención, dicho en palabras: «2 fallaron», «1 atrasado». */
const alertText = (health: PlatformProcessV3['health']): string => {
  const parts = (['stuck', 'failed', 'late'] as const)
    .filter((key) => (health[key] ?? 0) > 0)
    .map((key) => `${health[key]} ${PROCESS_HEALTH[key].text.toLowerCase()}`);
  return parts.join(', ') || 'Con alerta';
};

const SEVERITY: Record<AttentionKind, number> = { alert: 0, circuit: 1, budget: 2, paused: 3, pausedCompanies: 4 };

/**
 * «Lo que necesita atención», de lo más grave a lo menos: procesos con alerta, empresas con pausa automática, margen
 * de fallas agotado y lo que alguien dejó en pausa (para que no quede olvidado).
 */
export const attentionItems = (processes: PlatformProcessV3[]): AttentionItem[] =>
  processes
    .flatMap((p): AttentionItem[] => {
      const base = { process: p.process, title: p.title };
      const items: AttentionItem[] = [];
      if (p.alerts > 0 && !p.paused) {
        items.push({ ...base, key: `${p.process}:alert`, kind: 'alert', text: alertText(p.health), tone: 'danger' });
      }
      if (p.openCircuits > 0) {
        items.push({
          ...base,
          key: `${p.process}:circuit`,
          kind: 'circuit',
          text: `${plural(p.openCircuits, 'empresa', 'empresas')} en pausa automática por fallas seguidas`,
          tone: 'danger',
        });
      }
      if (p.slo.budgetLeft === 0) {
        items.push({
          ...base,
          key: `${p.process}:budget`,
          kind: 'budget',
          text: `Agotó el margen de fallas de la semana (éxito ${formatRate(p.slo.success7d)})`,
          tone: 'warn',
        });
      }
      if (p.paused) {
        items.push({
          ...base,
          key: `${p.process}:paused`,
          kind: 'paused',
          text: 'El proceso está en pausa',
          tone: 'warn',
        });
      }
      if (p.pausedCompanies > 0) {
        items.push({
          ...base,
          key: `${p.process}:pausedCompanies`,
          kind: 'pausedCompanies',
          text: `${plural(p.pausedCompanies, 'empresa', 'empresas')} en pausa`,
          tone: 'warn',
        });
      }
      return items;
    })
    .sort((a, b) => SEVERITY[a.kind] - SEVERITY[b.kind] || a.title.localeCompare(b.title, 'es'));

export interface ModuleSlo {
  module: string;
  processes: number;
  /** Promedio simple del éxito de 7 días de los procesos con dato; `null` si ninguno corrió. */
  success: number | null;
  punctuality: number | null;
  worst: PlatformProcessV3 | null;
}

const average = (values: number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;

/** El SLO de la semana por módulo (los procesos sin módulo van juntos en «Núcleo»). */
export const sloByModule = (processes: PlatformProcessV3[]): ModuleSlo[] => {
  const groups = new Map<string, PlatformProcessV3[]>();
  for (const p of processes) {
    const key = p.module ?? 'Núcleo';
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.entries()]
    .map(([module, items]) => {
      const measured = items.filter((p) => p.slo.success7d !== null);
      const worst = [...measured].sort((a, b) => (a.slo.success7d ?? 1) - (b.slo.success7d ?? 1))[0] ?? null;
      return {
        module,
        processes: items.length,
        success: average(measured.map((p) => p.slo.success7d ?? 0)),
        punctuality: average(items.flatMap((p) => (p.slo.punctuality7d === null ? [] : [p.slo.punctuality7d]))),
        worst,
      };
    })
    .sort((a, b) => a.module.localeCompare(b.module, 'es'));
};

/** Los módulos presentes en la lista, para el filtro. */
export const moduleOptions = (processes: PlatformProcessV3[]): { value: string; label: string }[] => [
  { value: '', label: 'Todos' },
  ...[...new Set(processes.map((p) => p.module ?? ''))]
    .sort((a, b) => a.localeCompare(b, 'es'))
    .map((module) => ({ value: module || 'core', label: module || 'Núcleo (sin módulo)' })),
];

export const matchesModule = (process: Pick<PlatformProcessV3, 'module'>, filter: string): boolean =>
  filter === '' || (filter === 'core' ? process.module === null : process.module === filter);

/** Una corrida salteada por pausa se nombra así, no como «otra instancia». */
export const isPausedRun = (run: Pick<ProcessRun, 'status' | 'counters'>): boolean =>
  run.status === 'skipped' && (run.counters.paused ?? 0) > 0;

/** Lo que se puede pegar en el buscador de trazas: el mismo formato que valida el back. */
export const TRACE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const traceIdError = (value: string): string | undefined => {
  if (value === '') return undefined;
  return TRACE_ID_PATTERN.test(value)
    ? undefined
    : 'Un identificador de traza tiene hasta 64 letras, números, guiones o guiones bajos';
};
