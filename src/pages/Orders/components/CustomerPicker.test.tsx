import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/api/errors';

const customers = vi.fn();
vi.mock('../../../hooks', () => ({ useDebounce: <T,>(value: T) => value }));
vi.mock('../../../services/queries/customers', () => ({
  useCustomers: () => customers() as unknown,
}));

import { CustomerPicker } from './CustomerPicker';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const renderPicker = () => render(<CustomerPicker selected={null} onSelect={vi.fn()} />);

const failing = (error: ApiError) => ({ data: undefined, isPending: false, error, refetch: vi.fn() });

describe('CustomerPicker', () => {
  it('ante un 403 dice que falta el permiso y no un «Sin resultados»', () => {
    customers.mockReturnValue(failing(new ApiError(403, ['Forbidden'])));
    renderPicker();
    expect(screen.getByRole('alert')).toHaveTextContent('No tenés permiso para ver los clientes');
    expect(screen.queryByText('Sin resultados')).not.toBeInTheDocument();
  });

  it('ante otro error muestra el mensaje de la API y deja reintentar', () => {
    customers.mockReturnValue(failing(new ApiError(500, ['Falló'])));
    renderPicker();
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar la lista de clientes: Falló');
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
