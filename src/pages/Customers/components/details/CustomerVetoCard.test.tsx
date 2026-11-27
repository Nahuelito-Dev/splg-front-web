import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VetoDeCliente } from '../../../../services/api/types';

const state = vi.hoisted(() => ({
  query: {} as Record<string, unknown>,
  refetch: vi.fn(),
}));
vi.mock('../../../../services/queries/customers', () => ({ useCustomerVetos: () => state.query }));
vi.mock('../../../../services/queries/userNames', () => ({
  useUserNames: () => ({ nameOf: (id: string | null) => (id === 'a-1' ? 'Lucía Admin' : null), loading: false }),
}));

import { CustomerVetoCard } from './CustomerVetoCard';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const veto = (over: Partial<VetoDeCliente>): VetoDeCliente => ({
  vetoId: 'v-1',
  userId: 'u-1',
  distributorId: 'd-1',
  reason: 'Amenazó al chofer',
  vetoedByUserId: 'a-1',
  vetoedAt: '2026-11-01T13:00:00Z',
  liftedAt: null,
  liftedByUserId: null,
  ...over,
});

describe('Historia de vetos', () => {
  it('mientras carga no muestra el vacío', () => {
    state.query = { data: undefined, isPending: true, error: null };
    render(<CustomerVetoCard customerId="c-1" />);
    expect(screen.queryByText('Sin vetos')).not.toBeInTheDocument();
  });

  it('sin vetos lo dice', () => {
    state.query = { data: [], isPending: false, error: null };
    render(<CustomerVetoCard customerId="c-1" />);
    expect(screen.getByText('Sin vetos')).toBeInTheDocument();
  });

  it('si falla la carga lo dice y deja reintentar, sin mostrar un vacío falso', () => {
    state.query = { data: undefined, isPending: false, error: new Error('boom'), refetch: state.refetch };
    render(<CustomerVetoCard customerId="c-1" />);
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar la historia de vetos');
    expect(screen.queryByText('Sin vetos')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(state.refetch).toHaveBeenCalled();
  });

  it('muestra quién vetó, el motivo y, si se levantó, quién y cuándo', () => {
    state.query = {
      data: [
        veto({ liftedAt: '2026-11-05T13:00:00Z', liftedByUserId: 'a-9' }),
        veto({ vetoId: 'v-2', reason: 'Otro' }),
      ],
      isPending: false,
      error: null,
    };
    render(<CustomerVetoCard customerId="c-1" />);
    expect(screen.getByText('Veto levantado')).toBeInTheDocument();
    expect(screen.getAllByText('Vetado')).toHaveLength(2);
    expect(screen.getByText('Motivo: Amenazó al chofer')).toBeInTheDocument();
    expect(screen.getAllByText('Por Lucía Admin')).toHaveLength(2);
    expect(screen.getByText('Lo levantó otro administrador')).toBeInTheDocument();
  });

  it('el veto vigente se marca como estado actual', () => {
    state.query = { data: [veto({})], isPending: false, error: null };
    render(<CustomerVetoCard customerId="c-1" />);
    expect(screen.getByText('Estado actual')).toBeInTheDocument();
  });
});
