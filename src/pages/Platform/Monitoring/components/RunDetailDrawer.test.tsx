import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failed, loading, ok } from '../../../../test/pageTest';

const state = vi.hoisted(() => ({ run: undefined as unknown, companies: undefined as unknown, asked: vi.fn() }));
vi.mock('../../../../services/queries/processMonitor', () => ({
  useProcessRun: (id: unknown) => {
    state.asked(id);
    return state.run;
  },
  useProcessRunCompanies: () => state.companies,
}));

import { RunDetailDrawer } from './RunDetailDrawer';

const run = (over: Record<string, unknown> = {}) => ({
  id: 'run-1',
  process: 'document_reading',
  title: 'Lector de documentos',
  distributorId: null,
  startedAt: '2026-12-02T12:00:00.000Z',
  finishedAt: '2026-12-02T12:00:02.000Z',
  durationMs: 1800,
  status: 'partial',
  counters: { processed: 2 },
  error: 'El proveedor rechazó a [oculto]',
  trigger: 'manual',
  module: 'M6',
  requestedBy: '0114a3eb-a5e8-438e-893e-876eda58dbb4',
  requestedByUser: {
    userId: '0114a3eb-a5e8-438e-893e-876eda58dbb4',
    fullName: 'Ana Plataforma',
    email: 'ana@splg.com',
  },
  instance: 'host:123',
  companies: { ok: 1, failed: 1 },
  errorFingerprint: 'd8763738adce5b8e',
  traceId: 'c-prueba',
  notifications: [],
  ...over,
});

const Where = () => {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
};
const draw = (runId: string | null = 'run-1', onClose = vi.fn()) =>
  render(
    <MemoryRouter initialEntries={['/platform/monitoring/processes/document_reading']}>
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
      <RunDetailDrawer runId={runId} onClose={onClose} />
    </MemoryRouter>,
  );

beforeEach(() => {
  state.run = ok(run());
  state.companies = ok({
    runId: 'run-1',
    status: 'partial',
    items: [
      {
        distributorId: 'a',
        name: 'Gas del Litoral',
        status: 'failed',
        startedAt: '2026-12-02T12:00:00.000Z',
        durationMs: 120,
        counters: {},
        error: 'El proveedor rechazó a [oculto]',
        errorFingerprint: 'd8763738adce5b8e',
      },
      {
        distributorId: 'b',
        name: 'Nahuel Gas',
        status: 'ok',
        startedAt: '2026-12-02T12:00:01.000Z',
        durationMs: 80,
        counters: { invited: 2 },
        error: null,
        errorFingerprint: null,
      },
    ],
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Detalle de una corrida', () => {
  it('tiempos, quién la disparó, contadores, empresas y el error saneado', () => {
    draw();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Lector de documentos');
    expect(dialog).toHaveTextContent('Con errores');
    expect(dialog).toHaveTextContent('Manual · la pidió Ana Plataforma');
    expect(dialog).toHaveTextContent('ana@splg.com');
    expect(dialog).not.toHaveTextContent(/58DBB4|0114a3eb/i);
    expect(dialog).toHaveTextContent('1,8 s');
    expect(dialog).toHaveTextContent('Procesados: 2');
    expect(dialog).toHaveTextContent('Huella: d8763738adce5b8e');
    expect(screen.getByText('Gas del Litoral')).toBeInTheDocument();
    expect(screen.getByText('Falló')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Invited: 2');
  });

  it('quien la pidió: sin cuenta, «Usuario eliminado»; sin nombre, el correo; por horario, nadie', () => {
    state.run = ok(run({ requestedByUser: null }));
    draw();
    expect(screen.getByRole('dialog')).toHaveTextContent('Manual · la pidió: Usuario eliminado');
    expect(screen.getByRole('dialog')).not.toHaveTextContent(/58DBB4|0114a3eb/i);
    cleanup();
    state.run = ok(run({ requestedByUser: { userId: 'u', fullName: null, email: 'ana@splg.com' } }));
    draw();
    expect(screen.getByRole('dialog')).toHaveTextContent('Manual · la pidió ana@splg.com');
    expect(screen.getAllByText(/ana@splg\.com/)).toHaveLength(1);
    cleanup();
    state.run = ok(run({ trigger: 'cron', requestedBy: null, requestedByUser: null }));
    draw();
    expect(screen.getByRole('dialog')).not.toHaveTextContent(/la pidió|Usuario eliminado/);
  });

  it('«Ver traza» cierra y lleva al buscador con la traza cargada', () => {
    const onClose = vi.fn();
    draw('run-1', onClose);
    fireEvent.click(screen.getByRole('button', { name: 'Ver traza' }));
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByTestId('where')).toHaveTextContent('/platform/monitoring?tab=trace&trace=c-prueba');
  });

  it('sin traza no ofrece verla; salteada por pausa se nombra así', () => {
    state.run = ok(run({ traceId: null, status: 'skipped', counters: { paused: 1 }, error: null }));
    draw();
    expect(screen.queryByRole('button', { name: 'Ver traza' })).not.toBeInTheDocument();
    expect(screen.getByText('Salteada (en pausa)')).toBeInTheDocument();
  });

  it('corrida sin recorrido por empresa, carga y error con reintento', () => {
    state.companies = ok({ runId: 'run-1', status: 'ok', items: [] });
    draw();
    expect(screen.getByText('Sin detalle por empresa')).toBeInTheDocument();
    cleanup();
    state.run = loading();
    draw();
    expect(screen.getByText('Cargando la corrida…')).toBeInTheDocument();
    cleanup();
    const refetch = vi.fn();
    state.run = failed(refetch);
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('cerrado no pide nada', () => {
    draw(null);
    expect(state.asked).toHaveBeenCalledWith(null);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
