import '@testing-library/jest-dom/vitest';
import type { GridColDef, GridRenderCellParams } from '@mui/x-data-grid';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProcessCompanyRow } from '../../../services/api/types';
import { failed, loading, mutation, ok, renderPage } from '../../../test/pageTest';

type Mutation = ReturnType<typeof mutation>;

const state = vi.hoisted(() => ({
  detail: undefined as unknown,
  companies: vi.fn(),
  run: undefined as unknown as Mutation,
  pause: undefined as unknown as Mutation,
  resume: undefined as unknown as Mutation,
  reset: undefined as unknown as Mutation,
  runDetail: vi.fn(),
  confirm: vi.fn(),
  narrow: false,
  notify: { success: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock('../../../services/queries/processMonitor', () => ({
  useProcessDetail: () => state.detail,
  useProcessCompanies: (process: unknown, params: unknown) => state.companies(process, params) as unknown,
  useRunProcess: () => state.run,
  usePauseProcess: () => state.pause,
  useResumeProcess: () => state.resume,
  useResetProcessCircuit: () => state.reset,
  useProcessRun: (id: unknown) => state.runDetail(id) as unknown,
  useProcessRunCompanies: () => ok({ runId: 'r1', status: 'ok', items: [] }),
}));
vi.mock('../../../utils/notifications', () => ({
  notify: state.notify,
  confirm: (options: unknown) => state.confirm(options) as unknown,
}));
// El DataGrid de MUI no maqueta columnas en jsdom: se dibuja cada celda tal cual.
vi.mock('../../../common/components/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ResponsiveTable: ({
    rows,
    columns,
    empty,
    renderCard,
  }: {
    rows: ProcessCompanyRow[];
    columns: GridColDef<ProcessCompanyRow>[];
    empty: ReactNode;
    renderCard: (row: ProcessCompanyRow) => ReactNode;
  }) =>
    rows.length === 0 ? (
      <div>{empty}</div>
    ) : (
      <div>
        {rows.map((row) => (
          <article key={row.distributorId}>
            {state.narrow
              ? renderCard(row)
              : columns.map((column) => (
                  <div key={column.field}>
                    {column.renderCell
                      ? column.renderCell({ row } as GridRenderCellParams<ProcessCompanyRow>)
                      : String((column.valueGetter as (p: { row: ProcessCompanyRow }) => unknown)({ row }))}
                  </div>
                ))}
          </article>
        ))}
      </div>
    ),
}));
vi.mock('../../../common/components/Navbar/useCrumbLeaf', () => ({ useCrumbLeaf: vi.fn() }));
// El gráfico es de recharts (mide el contenedor): acá importa que reciba la serie.
vi.mock('./components/ProcessSeriesChart', () => ({
  ProcessSeriesChart: ({ points }: { points: unknown[] }) => <p>Serie de {points.length} días</p>,
}));

import { ProcessDetailPage } from './ProcessDetailPage';

const detail = (over: Record<string, unknown> = {}) => ({
  process: 'repurchase_anticipate',
  title: 'Recompra: anticipación',
  module: 'M3',
  moduleKey: 'repurchase',
  periodSeconds: 3600,
  expectedEverySeconds: 3600,
  manualRun: 'empresa',
  pausable: true,
  perCompany: true,
  health: 'ok',
  lastRunAt: '2026-12-02T12:00:00.000Z',
  lastOkAt: '2026-12-02T12:00:00.000Z',
  nextExpectedAt: '2026-12-02T13:00:00.000Z',
  control: null,
  pausedCompanies: 1,
  openCircuits: 1,
  slo: {
    success7d: 0.98,
    punctuality7d: 1,
    success30d: 0.995,
    punctuality30d: 0.97,
    target: { success: 0.99, punctuality: 0.95 },
    budgetLeft: 0.4,
  },
  series30d: [{ day: '2026-12-01', ok: 23, failed: 1, runs: 24, partial: 0, skipped: 0, p95Ms: 300, maxMs: 500 }],
  lastRuns: [
    {
      id: 'run-1',
      process: 'repurchase_anticipate',
      title: 'Recompra: anticipación',
      distributorId: null,
      startedAt: '2026-12-02T12:00:00.000Z',
      finishedAt: '2026-12-02T12:00:01.000Z',
      durationMs: 900,
      status: 'skipped',
      counters: { paused: 1 },
      error: null,
      trigger: 'cron',
    },
  ],
  generatedAt: '2026-12-02T12:10:00.000Z',
  ...over,
});

const companyRow = (over: Record<string, unknown> = {}) => ({
  distributorId: 'a',
  name: 'Gas del Litoral',
  companyStatus: 'active',
  moduleEnabled: true,
  moduleOn: true,
  state: 'ok',
  lastStatus: 'ok',
  lastRunAt: '2026-12-02T12:00:00.000Z',
  lastOkAt: '2026-12-02T12:00:00.000Z',
  lastFailureAt: null,
  lastError: null,
  consecutiveFailures: 0,
  circuitOpenUntil: null,
  pause: null,
  ...over,
});

const URL = '/platform/monitoring/processes/repurchase_anticipate';
const render = () => renderPage(<ProcessDetailPage />, { url: URL, path: '/platform/monitoring/processes/:process' });
const rowOf = (name: string) => screen.getByText(name).closest('article') as HTMLElement;
/** Las acciones de una fila viven en su menú ⋯. */
const rowAction = (company: string, action: RegExp) => {
  fireEvent.click(screen.getByRole('button', { name: `Más acciones de ${company}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: action }));
};

beforeEach(() => {
  state.narrow = false;
  state.detail = ok(detail());
  state.companies.mockReturnValue(
    ok({
      items: [
        companyRow({
          distributorId: 'a',
          name: 'Gas del Litoral',
          state: 'circuit_open',
          lastError: 'El proveedor rechazó a [oculto]',
          consecutiveFailures: 3,
          circuitOpenUntil: new Date(Date.now() + 120_000).toISOString(),
        }),
        companyRow({ distributorId: 'b', name: 'Nahuel Gas' }),
        companyRow({
          distributorId: 'c',
          name: 'Garrafas Sur',
          state: 'paused',
          pause: { reason: 'Prueba', publicMessage: null, until: null },
        }),
      ],
      total: 3,
      generatedAt: '2026-12-02T12:10:00.000Z',
    }),
  );
  state.run = mutation();
  state.pause = mutation();
  state.resume = mutation();
  state.reset = mutation();
  state.runDetail.mockReturnValue(loading());
  state.confirm.mockResolvedValue(true);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Ficha de un proceso', () => {
  it('encabezado con salud y período, lo esperado, el SLO con su margen y la serie de 30 días', () => {
    render();
    expect(screen.getByRole('heading', { level: 1, name: 'Recompra: anticipación' })).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByText('Al día')).toBeInTheDocument();
    expect(screen.getByText(/Corre cada hora, empresa por empresa/)).toBeInTheDocument();
    expect(screen.getByText('Próxima esperada')).toBeInTheDocument();
    expect(screen.getByText('1 en pausa · 1 en pausa automática')).toBeInTheDocument();
    expect(screen.getByText('98 %')).toBeInTheDocument();
    expect(screen.getByText('99,5 %')).toBeInTheDocument();
    const budget = screen.getByRole('progressbar', { name: 'Margen de fallas que queda esta semana' });
    expect(budget).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('Serie de 1 días')).toBeInTheDocument();
    expect(screen.getByText('Salteada (en pausa)')).toBeInTheDocument();
  });

  it('«Correr ahora» pide confirmación, llama a la API y abre el detalle de la corrida aceptada', async () => {
    render();
    fireEvent.click(screen.getByRole('button', { name: 'Correr ahora' }));
    await waitFor(() => expect(state.run.mutate).toHaveBeenCalled());
    expect(state.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: '¿Correr «Recompra: anticipación» ahora?' }),
    );
    const [variables, handlers] = state.run.mutate.mock.calls[0] as [unknown, { onSuccess: (r: unknown) => void }];
    expect(variables).toEqual({ process: 'repurchase_anticipate', body: {} });
    handlers.onSuccess({ runId: 'run-nueva', traceId: 't1' });
    await waitFor(() => expect(state.runDetail).toHaveBeenLastCalledWith('run-nueva'));
  });

  it('sin confirmar no corre; un rechazo de la API (429, 409) se avisa', async () => {
    state.confirm.mockResolvedValueOnce(false);
    render();
    fireEvent.click(screen.getByRole('button', { name: 'Correr ahora' }));
    await waitFor(() => expect(state.confirm).toHaveBeenCalled());
    expect(state.run.mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Correr ahora' }));
    await waitFor(() => expect(state.run.mutate).toHaveBeenCalled());
    const [, handlers] = state.run.mutate.mock.calls[0] as [unknown, { onError: (e: unknown) => void }];
    handlers.onError(new Error('boom'));
    expect(state.notify.warn).toHaveBeenCalled();
  });

  it('«Pausar» valida motivo y manda sólo lo cargado', async () => {
    render();
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('¿Pausar «Recompra: anticipación»?')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Motivo/), { target: { value: 'corto' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pausar' }));
    expect(await within(dialog).findByText(/al menos 10 caracteres/)).toBeInTheDocument();
    expect(state.pause.mutate).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText(/Motivo/), { target: { value: 'El proveedor está caído' } });
    fireEvent.change(within(dialog).getByLabelText(/Mensaje para la empresa/), {
      target: { value: 'Estamos ajustando la recompra' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pausar' }));
    await waitFor(() => expect(state.pause.mutate).toHaveBeenCalled());
    expect(state.pause.mutate.mock.calls[0][0]).toEqual({
      process: 'repurchase_anticipate',
      body: { reason: 'El proveedor está caído', publicMessage: 'Estamos ajustando la recompra' },
    });
  });

  it('en pausa: muestra motivo, mensaje público y vencimiento; ofrece reanudar y bloquea «Correr ahora»', async () => {
    state.detail = ok(
      detail({
        control: {
          process: 'repurchase_anticipate',
          paused: true,
          reason: 'El proveedor está caído',
          publicMessage: 'Estamos ajustando la recompra',
          until: null,
          updatedBy: 'u1',
          updatedAt: '2026-12-02T11:00:00.000Z',
        },
      }),
    );
    render();
    const notice = screen.getByRole('status', { name: 'Proceso en pausa' });
    expect(notice).toHaveTextContent('En pausa hasta que se reanude');
    expect(notice).toHaveTextContent('Motivo: El proveedor está caído');
    expect(notice).toHaveTextContent('«Estamos ajustando la recompra»');
    expect(screen.queryByRole('button', { name: 'Pausar' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Correr ahora/ })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Reanudar' }));
    await waitFor(() => expect(state.resume.mutate).toHaveBeenCalled());
    expect(state.resume.mutate.mock.calls[0][0]).toEqual({ process: 'repurchase_anticipate' });
  });

  it('matriz: estado, fallas seguidas, error saneado y cuenta regresiva de la pausa automática', () => {
    render();
    const failing = rowOf('Gas del Litoral');
    expect(within(failing).getByText('Pausa automática')).toBeInTheDocument();
    expect(within(failing).getByText('El proveedor rechazó a [oculto]')).toBeInTheDocument();
    expect(within(failing).getByText(/Reintenta sola en 2 min/)).toBeInTheDocument();
    expect(within(rowOf('Garrafas Sur')).getByText('En pausa')).toBeInTheDocument();
    expect(within(rowOf('Nahuel Gas')).getByText('Al día')).toBeInTheDocument();
  });

  it('matriz: el nombre de la empresa no se corta y su tooltip lo trae completo', () => {
    render();
    const name = screen.getByText('Gas del Litoral');
    expect(name).toHaveAttribute('title', 'Gas del Litoral');
    expect(name).toHaveClass('line-clamp-2', 'whitespace-normal', 'break-words');
    expect(name).not.toHaveClass('block');
    expect(name).not.toHaveClass('truncate');
    expect(screen.getByText('El proveedor rechazó a [oculto]')).toHaveClass('text-danger');
  });

  it('matriz en el celular: tarjeta con el nombre, el estado debajo y las acciones', () => {
    state.narrow = true;
    render();
    const card = rowOf('Gas del Litoral');
    expect(within(card).getByText('Pausa automática')).toBeInTheDocument();
    expect(card).toHaveTextContent('Fallas seguidas: 3');
    expect(card).toHaveTextContent('Última correcta:');
    expect(within(card).getByRole('button', { name: 'Más acciones de Gas del Litoral' })).toBeInTheDocument();
  });

  it('acciones por fila con confirmación: reintentar B, cerrar el cortacircuito de A y reanudar C', async () => {
    render();
    rowAction('Nahuel Gas', /Reintentar/);
    await waitFor(() => expect(state.run.mutate).toHaveBeenCalled());
    expect(state.run.mutate.mock.calls[0][0]).toEqual({
      process: 'repurchase_anticipate',
      body: { distributorId: 'b' },
    });
    rowAction('Gas del Litoral', /Cerrar la pausa automática/);
    await waitFor(() => expect(state.reset.mutate).toHaveBeenCalled());
    expect(state.reset.mutate.mock.calls[0][0]).toEqual({ process: 'repurchase_anticipate', distributorId: 'a' });
    rowAction('Garrafas Sur', /Reanudar/);
    await waitFor(() => expect(state.resume.mutate).toHaveBeenCalled());
    expect(state.resume.mutate.mock.calls[0][0]).toEqual({ process: 'repurchase_anticipate', distributorId: 'c' });
    expect(state.confirm).toHaveBeenCalledTimes(3);
  });

  it('pausar una empresa abre el diálogo para esa empresa y manda su id', async () => {
    render();
    rowAction('Nahuel Gas', /Pausar/);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('¿Pausar «Recompra: anticipación» para Nahuel Gas?')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Motivo/), { target: { value: 'Pidió frenar los avisos' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pausar' }));
    await waitFor(() => expect(state.pause.mutate).toHaveBeenCalled());
    expect(state.pause.mutate.mock.calls[0][0]).toEqual({
      process: 'repurchase_anticipate',
      body: { reason: 'Pidió frenar los avisos', distributorId: 'b' },
    });
  });

  it('el filtro por estado se le pide a la API', () => {
    render();
    fireEvent.change(screen.getByRole('combobox', { name: /Estado/ }), { target: { value: 'paused' } });
    expect(state.companies).toHaveBeenLastCalledWith(
      'repurchase_anticipate',
      expect.objectContaining({ status: 'paused', offset: 0 }),
    );
  });

  it('un proceso global que no se corre a mano ni se pausa: sin acciones ni matriz', () => {
    state.detail = ok(detail({ manualRun: 'no', pausable: false, perCompany: false }));
    render();
    expect(screen.queryByRole('button', { name: 'Correr ahora' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pausar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Por empresa' })).not.toBeInTheDocument();
    expect(screen.getByText('No recorre empresas')).toBeInTheDocument();
  });

  it('tocar una corrida abre su detalle', () => {
    render();
    fireEvent.click(screen.getByRole('button', { name: /Ver la corrida del/ }));
    expect(state.runDetail).toHaveBeenLastCalledWith('run-1');
  });

  it('carga, error con reintento y matriz vacía', () => {
    state.detail = loading();
    render();
    expect(screen.getByText('Cargando el proceso…')).toBeInTheDocument();
    cleanup();
    const refetch = vi.fn();
    state.detail = failed(refetch);
    render();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
    cleanup();
    state.detail = ok(detail());
    state.companies.mockReturnValue(ok({ items: [], total: 0, generatedAt: '' }));
    render();
    expect(screen.getByText('Sin empresas')).toBeInTheDocument();
  });
});
