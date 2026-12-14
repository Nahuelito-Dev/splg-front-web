import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failed, loading, ok, renderPage } from '../../test/pageTest';
import { companyItem, platformProcesses } from '../../test/platformFixtures';

const state = vi.hoisted(() => ({
  processes: undefined as unknown,
  integrations: undefined as unknown,
  summary: undefined as unknown,
  summaryFor: vi.fn(),
  runs: vi.fn(),
  run: vi.fn(),
  trace: vi.fn(),
}));
vi.mock('../../services/queries/platformConsole', () => ({
  usePlatformProcesses: () => state.processes,
  useAllPlatformCompanies: () => ({
    companies: [companyItem({ id: 'c1', name: 'Nahuel Gas' }), companyItem({ id: 'c2' })],
    total: 2,
    loading: false,
    error: null,
  }),
}));
vi.mock('../../services/queries/platformIntegrations', () => ({ useIntegrations: () => state.integrations }));
vi.mock('../../services/queries/processRuns', () => ({
  useProcessSummary: (id: unknown) => {
    state.summaryFor(id);
    return state.summary;
  },
  useProcessRuns: (params: unknown) => state.runs(params) as unknown,
}));

vi.mock('../../services/queries/processMonitor', () => ({
  useProcessRun: (id: unknown) => state.run(id) as unknown,
  useProcessRunCompanies: () => ok({ runId: 'r1', status: 'ok', items: [] }),
  useTrace: (id: unknown) => state.trace(id) as unknown,
}));

import { PlatformMonitoring } from './PlatformMonitoring';

const summaryItem = (over: Record<string, unknown> = {}) => ({
  process: 'fleet_alerts',
  title: 'Aviso de vencimientos de flota',
  module: null,
  distributorId: 'c1',
  health: 'ok',
  lastRun: null,
  lastOkAt: null,
  expectedEverySeconds: 3600,
  nextExpectedAt: null,
  ...over,
});

const integration = (over: Record<string, unknown> = {}) => ({
  integration: 'osrm',
  label: 'Cálculo de rutas (OSRM)',
  state: 'ok',
  probeable: true,
  lastOkAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  lastErrorAt: null,
  lastError: null,
  calls15m: 120,
  errorRate15m: 0.02,
  p95Ms15m: 420,
  fallbacks15m: 0,
  companiesWithErrors: 0,
  ...over,
});

const render = (url = '/platform/monitoring?tab=processes') => renderPage(<PlatformMonitoring />, { url });

beforeEach(() => {
  state.integrations = ok({
    items: [
      integration(),
      integration({
        integration: 'mercadopago',
        label: 'Mercado Pago',
        state: 'down',
        lastErrorAt: '2026-12-12T10:00:00.000Z',
        lastError: 'Mercado Pago no respondió',
        errorRate15m: 0.6,
        companiesWithErrors: 3,
      }),
      integration({ integration: 'resend', label: 'Correo (Resend)', state: 'not_configured', probeable: false }),
    ],
  });
  state.processes = ok(platformProcesses());
  state.summary = ok({ items: [summaryItem()], alerts: 0, generatedAt: '2026-11-14T17:00:00.000Z' });
  state.runs.mockReturnValue(ok({ items: [], total: 0 }));
  state.run.mockReturnValue(loading());
  state.trace.mockReturnValue(loading());
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Monitoreo (plataforma)', () => {
  it('por proceso: alerta general, lo que tiene alertas primero y la salud por empresa', () => {
    render();
    expect(screen.getByRole('alert')).toHaveTextContent('1 proceso necesita atención');
    const list = screen.getByText('Por proceso').closest('div.rounded-card') ?? document.body;
    const titles = within(list as HTMLElement)
      .getAllByText(/Aviso de stock bajo|Despacho: tic de asignación/)
      .map((n) => n.textContent);
    expect(titles).toEqual(['Aviso de stock bajo', 'Despacho: tic de asignación']);
    expect(screen.getByText('Atrasado: 1')).toBeInTheDocument();
    expect(screen.getByText('Al día: 3')).toBeInTheDocument();
    expect(screen.getByText('2 fallas en 24 h')).toBeInTheDocument();
    expect(screen.getByText(/cada 15 s · 3 empresas/)).toBeInTheDocument();
  });

  it('sin empresa elegida pide el resumen de todas y rotula cada tarjeta con la suya', () => {
    render();
    expect(state.summaryFor).toHaveBeenLastCalledWith(undefined);
    expect(screen.getByText('Nahuel Gas')).toBeInTheDocument();
  });

  it('una empresa que no está en la lista de vigentes no se rotula como «otra»', () => {
    state.summary = ok({
      items: [summaryItem({ distributorId: 'c-baja' })],
      alerts: 0,
      generatedAt: '2026-11-14T17:00:00.000Z',
    });
    render();
    expect(screen.getByText(/· Empresa no vigente/)).toBeInTheDocument();
    expect(screen.queryByText(/Otra distribuidora/)).not.toBeInTheDocument();
  });

  it('con una empresa elegida pide su resumen y su historial', () => {
    render('/platform/monitoring?tab=processes&company=c1');
    expect(state.summaryFor).toHaveBeenLastCalledWith('c1');
    expect(state.runs).toHaveBeenLastCalledWith(expect.objectContaining({ distributorId: 'c1' }));
  });

  it('elegir una empresa en el selector filtra', () => {
    render();
    fireEvent.change(screen.getByLabelText('Empresa'), { target: { value: 'c1' } });
    expect(state.summaryFor).toHaveBeenLastCalledWith('c1');
  });

  it('una empresa sin procesos muestra el vacío', () => {
    state.summary = ok({ items: [], alerts: 0, generatedAt: '' });
    render('/platform/monitoring?tab=processes&company=c2');
    expect(screen.getByText('Sin procesos para mostrar')).toBeInTheDocument();
  });

  it('carga de pantalla entera y error con reintento', () => {
    state.processes = loading();
    render();
    expect(screen.getByText('Cargando los procesos…')).toBeInTheDocument();
    cleanup();
    const refetch = vi.fn();
    state.processes = failed(refetch);
    render();
    fireEvent.click(screen.getAllByRole('button', { name: 'Reintentar' })[0]);
    expect(refetch).toHaveBeenCalled();
  });

  it('cada proceso lleva a su ficha y muestra la semana, lo que está en pausa y las pausas automáticas', () => {
    const data = platformProcesses();
    data.items[0] = { ...data.items[0], paused: true, pausedCompanies: 2, openCircuits: 1 };
    state.processes = ok(data);
    render();
    const link = screen.getByRole('link', { name: 'Ver la ficha de Despacho: tic de asignación' });
    expect(link).toHaveAttribute('href', '/platform/monitoring/processes/dispatch_tick');
    expect(within(link).getByText('En pausa')).toBeInTheDocument();
    expect(within(link).getByText('En pausa: 2 emp.')).toBeInTheDocument();
    expect(within(link).getByText('Pausa automática: 1')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Aviso de stock bajo: 3 corridas en los últimos 7 días, 2 con falla' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Éxito 7 días: 50 %')).toBeInTheDocument();
  });

  it('el filtro por módulo deja sólo los procesos de ese módulo', () => {
    render();
    const dispatch = { name: 'Ver la ficha de Despacho: tic de asignación' };
    const stock = { name: 'Ver la ficha de Aviso de stock bajo' };
    fireEvent.change(screen.getByLabelText('Módulo'), { target: { value: 'M1' } });
    expect(screen.getByRole('link', dispatch)).toBeInTheDocument();
    expect(screen.queryByRole('link', stock)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Módulo'), { target: { value: 'core' } });
    expect(screen.getByRole('link', stock)).toBeInTheDocument();
    expect(screen.queryByRole('link', dispatch)).not.toBeInTheDocument();
  });

  it('resumen (pestaña inicial): lo que necesita atención de lo más grave a lo menos y el SLO por módulo', () => {
    const data = platformProcesses();
    data.items[0] = { ...data.items[0], paused: true, openCircuits: 1 };
    state.processes = ok(data);
    render('/platform/monitoring');
    expect(screen.getByRole('tab', { name: /Resumen/ })).toHaveAttribute('aria-selected', 'true');
    const card = screen.getByText('Lo que necesita atención').closest('div.rounded-card') as HTMLElement;
    const texts = within(card)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(texts[0]).toContain('Aviso de stock bajo');
    expect(texts[0]).toContain('1 atrasado');
    expect(texts[1]).toContain('1 empresa en pausa automática por fallas seguidas');
    expect(texts[2]).toContain('Agotó el margen de fallas de la semana');
    expect(texts[3]).toContain('El proceso está en pausa');
    const slo = screen.getByText('Objetivo de servicio por módulo').closest('div.rounded-card') as HTMLElement;
    expect(within(slo).getByText('M1')).toBeInTheDocument();
    expect(within(slo).getByText('Núcleo')).toBeInTheDocument();
    expect(within(slo).getByText('50 %')).toBeInTheDocument();
  });

  it('resumen sin nada que atender: «Todo en orden»', () => {
    const data = platformProcesses();
    data.items = [data.items[0]];
    data.alerts = 0;
    state.processes = ok(data);
    render('/platform/monitoring');
    expect(screen.getByText('Todo en orden')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('traza: valida el identificador, busca y muestra la línea de tiempo; una corrida abre su detalle', () => {
    state.trace.mockImplementation((id: string) =>
      id === 'c-abc'
        ? ok({
            traceId: 'c-abc',
            items: [
              {
                at: '2026-11-14T17:00:00.000Z',
                kind: 'audit',
                summary: 'POST /v3/platform/processes/:process/run — 202',
                distributorId: null,
                link: null,
              },
              {
                at: '2026-11-14T17:00:01.000Z',
                kind: 'process_run',
                summary: 'Recompra: anticipación — ok (manual, 412 ms)',
                distributorId: 'c1',
                link: { entity: 'process-run', id: 'run-9' },
              },
            ],
          })
        : loading(),
    );
    render('/platform/monitoring?tab=trace');
    expect(screen.getByText('Todavía no buscaste nada')).toBeInTheDocument();
    const input = screen.getByLabelText('Identificador de la traza');
    fireEvent.change(input, { target: { value: 'con espacios!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(screen.getByText(/hasta 64 letras, números, guiones/)).toBeInTheDocument();
    expect(state.trace).not.toHaveBeenCalledWith('con espacios!');
    fireEvent.change(input, { target: { value: ' c-abc ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(state.trace).toHaveBeenLastCalledWith('c-abc');
    expect(screen.getByText('POST /v3/platform/processes/:process/run — 202')).toBeInTheDocument();
    expect(screen.getByText(/· Plataforma/)).toBeInTheDocument();
    expect(screen.getByText(/· Nahuel Gas/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver la corrida' }));
    expect(state.run).toHaveBeenLastCalledWith('run-9');
  });

  it('traza que no existe: lo dice sin tratarlo como error', () => {
    state.trace.mockReturnValue({ ...failed(), error: { isAxiosError: true, response: { status: 404, data: {} } } });
    render('/platform/monitoring?tab=trace&trace=nada');
    expect(screen.getByText('No hay nada con esa traza')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  describe('pestaña Integraciones', () => {
    const url = '/platform/monitoring?tab=integrations';

    it('el contador cuenta las caídas y las que tienen problemas', () => {
      render(url);
      expect(screen.getByRole('tab', { name: /Integraciones/ })).toHaveTextContent('1');
      cleanup();
      state.integrations = ok({ items: [integration({ state: 'degraded' }), integration({ integration: 's3' })] });
      render(url);
      expect(screen.getByRole('tab', { name: /Integraciones/ })).toHaveTextContent('1');
      cleanup();
      state.integrations = ok({ items: [integration()] });
      render(url);
      expect(screen.getByRole('tab', { name: /Integraciones/ })).toHaveTextContent('0');
    });

    it('lista las caídas primero, con estado, última buena y falla, error y números de 15 minutos', () => {
      render(url);
      const links = screen.getAllByRole('link', { name: /Ver la ficha de/ });
      expect(links.map((l) => l.getAttribute('aria-label'))).toEqual([
        'Ver la ficha de Mercado Pago',
        'Ver la ficha de Cálculo de rutas (OSRM)',
        'Ver la ficha de Correo (Resend)',
      ]);
      const mp = links[0];
      expect(mp).toHaveAttribute('href', '/platform/monitoring/integrations/mercadopago');
      expect(within(mp).getByText('Caída')).toBeInTheDocument();
      expect(within(mp).getByText('Mercado Pago no respondió')).toBeInTheDocument();
      expect(within(mp).getByText('60 %')).toBeInTheDocument();
      expect(within(mp).getByText('3')).toBeInTheDocument();
      const [, lastFailure] = Array.from(mp.querySelectorAll('time[title]'));
      expect(lastFailure).toHaveAttribute('datetime', '2026-12-12T10:00:00.000Z');
      const osrm = links[1];
      expect(within(osrm).getByText('Funciona')).toBeInTheDocument();
      expect(within(osrm).getByText('420 ms')).toBeInTheDocument();
      expect(within(osrm).getByText(/Última falla:/)).toHaveTextContent('ninguna');
      expect(within(links[2]).getByText('Sin configurar')).toBeInTheDocument();
      expect(within(links[2]).getByText(/Falta cargar su configuración/)).toBeInTheDocument();
    });

    it('un servicio sin llamadas ni sondeos dice «Sin datos»', () => {
      state.integrations = ok({ items: [integration({ state: 'unknown', calls15m: 0, p95Ms15m: null })] });
      render(url);
      expect(screen.getByText('Sin datos')).toBeInTheDocument();
      expect(screen.getByText('Todavía no hubo llamadas ni sondeos.')).toBeInTheDocument();
    });

    it('sin servicios muestra el vacío; carga y error con reintento', () => {
      state.integrations = ok({ items: [] });
      render(url);
      expect(screen.getByText('Sin servicios')).toBeInTheDocument();
      cleanup();
      state.integrations = loading();
      render(url);
      expect(screen.getByText('Cargando los servicios…')).toBeInTheDocument();
      cleanup();
      const refetch = vi.fn();
      state.integrations = failed(refetch);
      render(url);
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
      expect(refetch).toHaveBeenCalled();
    });
  });
});
