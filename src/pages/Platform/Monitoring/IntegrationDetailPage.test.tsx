import '@testing-library/jest-dom/vitest';
import type { GridColDef, GridRenderCellParams } from '@mui/x-data-grid';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/api/errors';
import type { IntegrationEvent } from '../../../services/api/types';
import { failed, loading, mutation, ok, renderPage } from '../../../test/pageTest';

type Mutation = ReturnType<typeof mutation>;

const state = vi.hoisted(() => ({
  summaries: undefined as unknown,
  detail: vi.fn(),
  events: vi.fn(),
  probe: undefined as unknown as Mutation,
}));
vi.mock('../../../services/queries/platformIntegrations', () => ({
  useIntegrations: () => state.summaries,
  useIntegrationDetail: (integration: unknown, params: unknown) => state.detail(integration, params) as unknown,
  useIntegrationEvents: (integration: unknown, params: unknown) => state.events(integration, params) as unknown,
  useProbeIntegration: () => state.probe,
}));
// El DataGrid de MUI no maqueta columnas en jsdom: se dibuja cada celda tal cual.
vi.mock('../../../common/components/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  DataTable: ({
    rows,
    columns,
    empty,
  }: {
    rows: IntegrationEvent[];
    columns: GridColDef<IntegrationEvent>[];
    empty: ReactNode;
  }) =>
    rows.length === 0 ? (
      <div>{empty}</div>
    ) : (
      <div>
        {rows.map((row) => (
          <article key={row.eventId}>
            {columns.map((column) => (
              <div key={column.field}>
                {column.renderCell
                  ? column.renderCell({ row } as GridRenderCellParams<IntegrationEvent>)
                  : String((column.valueGetter as (p: { row: IntegrationEvent }) => unknown)({ row }))}
              </div>
            ))}
          </article>
        ))}
      </div>
    ),
}));
vi.mock('../../../common/components/Navbar/useCrumbLeaf', () => ({ useCrumbLeaf: vi.fn() }));
vi.mock('../components/CompanySelect', () => ({
  CompanySelect: ({ value, onChange }: { value: string; onChange: (id: string) => void }) => (
    <select aria-label="Empresa" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Todas las empresas</option>
      <option value="c1">Nahuel Gas</option>
    </select>
  ),
}));
// El gráfico es de recharts (mide el contenedor): acá importa que reciba las series ya sumadas.
vi.mock('./components/IntegrationChart', () => ({
  IntegrationChart: ({
    points,
    granularity,
  }: {
    points: { calls: number; failures: number }[];
    granularity: string;
  }) => (
    <p>
      Gráfico {granularity}: {points.map((p) => `${p.calls}/${p.failures}`).join(' ')}
    </p>
  ),
}));

import { IntegrationDetailPage } from './IntegrationDetailPage';

const summary = (over: Record<string, unknown> = {}) => ({
  integration: 'osrm',
  label: 'Cálculo de rutas (OSRM)',
  state: 'degraded',
  probeable: true,
  lastOkAt: '2026-12-12T10:00:00.000Z',
  lastErrorAt: '2026-12-12T11:00:00.000Z',
  lastError: 'OSRM no respondió',
  calls15m: 40,
  errorRate15m: 0.12,
  p95Ms15m: 900,
  fallbacks15m: 2,
  companiesWithErrors: 0,
  ...over,
});

const point = (over: Record<string, unknown> = {}) => ({
  bucket: '2026-12-12T10:00:00.000Z',
  operation: 'table',
  calls: 10,
  errors: 1,
  timeouts: 1,
  fallbacks: 0,
  rejected: 0,
  avgMs: 200,
  p95Ms: 400,
  ...over,
});

const detail = (over: Record<string, unknown> = {}) => ({
  integration: 'osrm',
  label: 'Cálculo de rutas (OSRM)',
  from: '2026-12-11T00:00:00.000Z',
  to: '2026-12-12T00:00:00.000Z',
  granularity: 'hour',
  series: [
    point(),
    point({ operation: 'route', calls: 30, errors: 0, timeouts: 0, avgMs: 100, fallbacks: 2 }),
    point({ bucket: '2026-12-12T11:00:00.000Z', calls: 5, errors: 0, timeouts: 0, avgMs: null }),
  ],
  byCompany: [],
  ...over,
});

const event = (over: Record<string, unknown> = {}) => ({
  eventId: 'e1',
  integration: 'mercadopago',
  operation: 'payment_get',
  kind: 'call_failed',
  outcome: 'error',
  distributorId: 'c1',
  distributorName: 'Nahuel Gas',
  linked: true,
  httpStatus: 502,
  durationMs: 1500,
  refType: 'payment',
  refId: 'p1',
  error: 'Bad gateway [oculto]',
  responseExcerpt: null,
  traceId: null,
  createdAt: '2026-12-12T11:00:00.000Z',
  ...over,
});

const probeResult = (over: Record<string, unknown> = {}) => ({
  integration: 'osrm',
  probedAt: '2026-12-12T12:00:00.000Z',
  ok: true,
  configured: true,
  durationMs: 320,
  error: null,
  state: 'ok',
  ...over,
});

const URL = '/platform/monitoring/integrations/osrm';
const render = (url = URL) =>
  renderPage(<IntegrationDetailPage />, { url, path: '/platform/monitoring/integrations/:integration' });

beforeEach(() => {
  state.summaries = ok({ items: [summary(), summary({ integration: 'mercadopago', label: 'Mercado Pago' })] });
  state.detail.mockReturnValue(ok(detail()));
  state.events.mockReturnValue(ok({ items: [event()], total: 1, limit: 50, offset: 0 }));
  state.probe = mutation();
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Ficha de un servicio externo', () => {
  it('encabezado con estado, últimas llamadas y último error', () => {
    render();
    expect(screen.getByRole('heading', { level: 1, name: 'Cálculo de rutas (OSRM)' })).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByText('Con problemas')).toBeInTheDocument();
    expect(screen.getByText('Último error')).toBeInTheDocument();
    expect(screen.getByText('OSRM no respondió')).toBeInTheDocument();
    expect(screen.getByText('12 %')).toBeInTheDocument();
  });

  it('suma las operaciones por balde y arma la tabla por operación con la demora media ponderada', () => {
    render();
    expect(screen.getByText('Gráfico hour: 40/2 5/0')).toBeInTheDocument();
    const route = screen.getByRole('row', { name: /^Trazar un recorrido/ });
    expect(
      within(route)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['30', '0', '0', '2', '0', '100 ms']);
    const table = screen.getByRole('row', { name: /^Calcular distancias/ });
    expect(
      within(table)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['15', '1', '1', '0', '0', '200 ms']);
  });

  it('«Probar ahora» llama al sondeo y muestra el resultado en línea', () => {
    state.probe = mutation({ data: probeResult() });
    render();
    fireEvent.click(screen.getByRole('button', { name: 'Probar ahora' }));
    expect(state.probe.mutate).toHaveBeenCalledWith('osrm');
    expect(screen.getByRole('status')).toHaveTextContent('El servicio respondió bien en 320 ms.');
  });

  it('un sondeo fallido muestra el error saneado y uno sin configurar lo dice', () => {
    state.probe = mutation({ data: probeResult({ ok: false, durationMs: 5000, error: 'Plazo vencido' }) });
    render();
    expect(screen.getByRole('status')).toHaveTextContent('El sondeo falló a los 5 s: Plazo vencido');
    cleanup();
    state.probe = mutation({ data: probeResult({ ok: false, configured: false, durationMs: null }) });
    render();
    expect(screen.getByRole('status')).toHaveTextContent('No se probó: falta cargar la configuración');
  });

  it('un 429 del sondeo muestra el mensaje del back sin romper la pantalla', () => {
    state.probe = mutation({
      error: new ApiError(429, ['Ya se probó hace instantes: esperá un minuto'], 'INTEGRATION_PROBE_COOLDOWN'),
    });
    render();
    expect(screen.getByRole('alert')).toHaveTextContent('Ya se probó hace instantes: esperá un minuto');
    expect(screen.getByRole('heading', { level: 1, name: 'Cálculo de rutas (OSRM)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Probar ahora' })).toBeInTheDocument();
  });

  it('un servicio que no se sondea no tiene el botón', () => {
    state.summaries = ok({ items: [summary({ probeable: false })] });
    render();
    expect(screen.queryByRole('button', { name: 'Probar ahora' })).not.toBeInTheDocument();
  });

  it('el período por omisión es 24 horas y cambiarlo, o elegir una empresa, se le pide a la API', () => {
    render();
    const first = state.detail.mock.calls[0] as [string, { from: string; distributorId?: string }];
    expect(first[0]).toBe('osrm');
    const hours = (Date.now() - new Date(first[1].from).getTime()) / 3_600_000;
    expect(hours).toBeGreaterThanOrEqual(24);
    expect(hours).toBeLessThan(25.01);
    fireEvent.change(screen.getByRole('combobox', { name: 'Período' }), { target: { value: '7d' } });
    const week = state.detail.mock.calls.at(-1) as [string, { from: string }];
    expect((Date.now() - new Date(week[1].from).getTime()) / 3_600_000).toBeGreaterThanOrEqual(24 * 7);
    fireEvent.change(screen.getByRole('combobox', { name: 'Empresa' }), { target: { value: 'c1' } });
    expect(state.detail).toHaveBeenLastCalledWith('osrm', expect.objectContaining({ distributorId: 'c1' }));
    expect(state.events).toHaveBeenLastCalledWith('osrm', expect.objectContaining({ distributorId: 'c1' }));
  });

  it('con la ficha abierta el período se corre con el reloj: no se agranda hasta pasar el máximo del back', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-13T10:30:00.000Z'));
      render();
      const antes = (state.detail.mock.calls.at(-1) as [string, { from: string }])[1].from;
      expect(antes).toBe('2026-12-12T10:00:00.000Z');
      act(() => {
        vi.advanceTimersByTime(2 * 3_600_000);
      });
      const despues = (state.detail.mock.calls.at(-1) as [string, { from: string }])[1].from;
      expect(despues).toBe('2026-12-12T12:00:00.000Z');
      expect(state.events).toHaveBeenLastCalledWith('osrm', expect.objectContaining({ from: despues }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('con `byCompany` muestra la tabla por empresa con enlace a su ficha; sin él, no', () => {
    render();
    expect(screen.queryByRole('table', { name: 'Llamadas por empresa' })).not.toBeInTheDocument();
    cleanup();
    state.detail.mockReturnValue(
      ok(
        detail({
          byCompany: [
            {
              distributorId: 'c1',
              name: 'Nahuel Gas',
              calls: 9,
              errors: 2,
              timeouts: 0,
              fallbacks: 0,
              rejected: 1,
              p95Ms: 800,
            },
          ],
        }),
      ),
    );
    render();
    const link = screen.getByRole('link', { name: 'Nahuel Gas' });
    expect(link).toHaveAttribute('href', '/distributors/c1?tab=integrations');
  });

  it('bitácora: fecha, operación, error tal cual viene, tipo, resultado, empresa, HTTP y demora', () => {
    render();
    const log = screen.getByRole('region', { name: 'Bitácora de eventos' });
    expect(within(log).getByText('Consultar un pago')).toBeInTheDocument();
    expect(within(log).getByText('Bad gateway [oculto]')).toBeInTheDocument();
    expect(within(log).getByText('Llamada fallida')).toBeInTheDocument();
    expect(within(log.querySelector('article') as HTMLElement).getByText('Error')).toBeInTheDocument();
    expect(within(log).getByText('Nahuel Gas')).toBeInTheDocument();
    expect(within(log).getByText('502')).toBeInTheDocument();
    expect(within(log).getByText('1,5 s')).toBeInTheDocument();
    expect(state.events).toHaveBeenLastCalledWith(
      'osrm',
      expect.objectContaining({ limit: 50, offset: 0, outcome: undefined, linked: undefined }),
    );
  });

  it('el filtro por resultado se le pide a la API; «sin vincular» sólo en Mercado Pago', () => {
    render();
    expect(screen.queryByRole('combobox', { name: 'Vinculación' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Resultado' }), { target: { value: 'timeout' } });
    expect(state.events).toHaveBeenLastCalledWith('osrm', expect.objectContaining({ outcome: 'timeout', offset: 0 }));
    cleanup();
    state.detail.mockReturnValue(ok(detail({ integration: 'mercadopago' })));
    render('/platform/monitoring/integrations/mercadopago');
    fireEvent.change(screen.getByRole('combobox', { name: 'Vinculación' }), { target: { value: 'unlinked' } });
    expect(state.events).toHaveBeenLastCalledWith('mercadopago', expect.objectContaining({ linked: false }));
  });

  it('un evento sin empresa vinculada lo dice; la bitácora vacía y con error tienen su estado', () => {
    state.events.mockReturnValue(
      ok({
        items: [
          event({ distributorId: null, distributorName: null, linked: false, httpStatus: null, durationMs: null }),
        ],
        total: 1,
        limit: 50,
        offset: 0,
      }),
    );
    render();
    expect(screen.getByText('Sin vincular')).toBeInTheDocument();
    cleanup();
    state.events.mockReturnValue(ok({ items: [], total: 0, limit: 50, offset: 0 }));
    render();
    expect(screen.getByText('Sin eventos')).toBeInTheDocument();
    cleanup();
    const refetch = vi.fn();
    state.events.mockReturnValue(failed(refetch));
    render();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('sin llamadas en el período muestra el vacío en vez del gráfico', () => {
    state.detail.mockReturnValue(ok(detail({ series: [] })));
    render();
    expect(screen.getByText('Sin llamadas')).toBeInTheDocument();
    expect(screen.getByText('Sin operaciones')).toBeInTheDocument();
  });

  it('carga, error con reintento y servicio inexistente', () => {
    state.detail.mockReturnValue(loading());
    render();
    expect(screen.getByText('Cargando el servicio…')).toBeInTheDocument();
    cleanup();
    const refetch = vi.fn();
    state.detail.mockReturnValue({ ...failed(refetch) });
    render();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
    cleanup();
    state.detail.mockReturnValue(ok(detail()));
    state.summaries = ok({ items: [] });
    render();
    expect(screen.getByText('El servicio no existe')).toBeInTheDocument();
  });
});
