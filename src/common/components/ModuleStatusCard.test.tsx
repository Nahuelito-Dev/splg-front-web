import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  modules: undefined as unknown,
  context: 'company-1' as string | null,
  query: {} as Record<string, unknown>,
  refetch: vi.fn(),
}));
vi.mock('../../services/queries/modules', () => ({
  useCompanyModules: () => ({
    data: state.modules,
    isPending: state.modules === undefined,
    isError: false,
    error: null,
    isFetching: false,
    refetch: state.refetch,
    ...state.query,
  }),
}));
vi.mock('../../services/queries/companyContext', () => ({
  useCompanyContext: () => state.context,
}));

import { ModuleStatusCard } from './ModuleStatusCard';

const module = (status: Record<string, unknown>) => ({
  key: 'repurchase',
  label: 'Recompra anticipada',
  enabled: true,
  effective: true,
  status: { state: 'working', lastActivity: null, nextAt: null, message: null, ...status },
});

afterEach(() => {
  cleanup();
  state.modules = undefined;
  state.context = 'company-1';
  state.query = {};
  state.refetch.mockReset();
});

describe('Estado del módulo (lo que ve la empresa)', () => {
  it('funcionando: última actividad con su resumen y la próxima', () => {
    state.modules = [
      module({
        lastActivity: { at: '2026-12-01T09:00:00.000Z', summary: '14 invitaciones' },
        nextAt: '2026-12-02T09:00:00.000Z',
      }),
    ];
    render(<ModuleStatusCard module="repurchase" />);
    const card = screen.getByRole('region', { name: 'Estado de Recompra anticipada' });
    expect(card).toHaveTextContent('Funcionando');
    expect(card).toHaveTextContent(/Última actividad: .*\(14 invitaciones\)/);
    expect(card).toHaveTextContent(/Próxima: /);
  });

  it('funcionando sin actividad todavía', () => {
    state.modules = [module({})];
    render(<ModuleStatusCard module="repurchase" />);
    expect(screen.getByText('Todavía sin actividad')).toBeInTheDocument();
  });

  it('en pausa: sólo el mensaje público de la plataforma', () => {
    state.modules = [module({ state: 'paused', message: 'Estamos ajustando la recompra' })];
    render(<ModuleStatusCard module="repurchase" />);
    expect(screen.getByText('En pausa')).toBeInTheDocument();
    expect(screen.getByText('Estamos ajustando la recompra')).toBeInTheDocument();
    expect(screen.queryByText(/Última actividad/)).not.toBeInTheDocument();
  });

  it('en pausa sin mensaje: un texto propio, nunca el motivo interno', () => {
    state.modules = [module({ state: 'paused' })];
    render(<ModuleStatusCard module="repurchase" />);
    expect(screen.getByText(/Lo estamos revisando/)).toBeInTheDocument();
  });

  it('apagado por la empresa y no incluido', () => {
    state.modules = [module({ state: 'off' })];
    render(<ModuleStatusCard module="repurchase" />);
    expect(screen.getByText('Apagado por vos')).toBeInTheDocument();
    cleanup();
    state.modules = [module({ state: 'not_in_plan' })];
    render(<ModuleStatusCard module="repurchase" />);
    expect(screen.getByText('No incluido en tu plan')).toBeInTheDocument();
  });

  it('en la plataforma (sin empresa) no dibuja nada', () => {
    state.context = null;
    state.query = { isPending: true };
    const { container } = render(<ModuleStatusCard module="repurchase" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('cargando: una franja de espera con el mismo lugar, anunciada a los lectores de pantalla', () => {
    render(<ModuleStatusCard module="repurchase" />);
    const card = screen.getByRole('region', { name: 'Estado del módulo' });
    expect(card).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Cargando el estado del módulo');
  });

  it('si no se pudo leer: avisa y deja reintentar', () => {
    state.query = { isPending: false, isError: true, error: new Error('Sin conexión') };
    render(<ModuleStatusCard module="repurchase" />);
    expect(screen.getByRole('alert')).toHaveTextContent(/No pudimos leer el estado del módulo/);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(state.refetch).toHaveBeenCalledTimes(1);
  });

  it('con una lectura anterior, un error al refrescar no tapa el estado', () => {
    state.modules = [module({})];
    state.query = { isError: true, error: new Error('Sin conexión') };
    render(<ModuleStatusCard module="repurchase" />);
    expect(screen.getByText('Funcionando')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('si la respuesta no trae el módulo (no habilitado), no dibuja nada', () => {
    state.modules = [{ ...module({}), key: 'document_reading' }];
    const { container } = render(<ModuleStatusCard module="repurchase" />);
    expect(container).toBeEmptyDOMElement();
  });
});
