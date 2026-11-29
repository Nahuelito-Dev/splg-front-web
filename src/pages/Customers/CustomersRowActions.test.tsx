import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { GridColDef, GridRenderCellParams } from '@mui/x-data-grid';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import { toApiError } from '../../services/api/errors';
import type { Customer } from '../../services/api/types';

const mocks = vi.hoisted(() => ({ confirm: vi.fn(), mutate: vi.fn(), veto: vi.fn(), lift: vi.fn() }));
const session = vi.hoisted(() => ({ readOnly: false, canManage: true, vetoed: false }));

vi.mock('../../hooks', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  usePermissions: () => ({ canManageCustomerAccounts: true, operateHint: undefined, readOnly: session.readOnly }),
  usePermiso: () => ({ allowed: session.canManage, known: true }),
}));
vi.mock('../../utils/notifications', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  confirm: mocks.confirm,
}));
vi.mock('../../services/queries/customers', () => ({
  useCustomers: () => ({ data: { rows: [{ ...CUSTOMER, vetoed: session.vetoed }], total: 1 }, isFetching: false }),
  useCustomerStatusCounts: () => ({ all: 1, active: 1, blocked: 0 }),
  useRemoveCustomer: () => ({ mutate: mocks.mutate }),
  useRestoreCustomer: () => ({ mutate: vi.fn() }),
  useRemovedCustomers: () => ({ data: undefined, isFetching: false }),
  useRemovedCustomerCount: () => null,
  useVetoCustomer: () => ({ mutate: mocks.veto, isPending: false }),
  useLiftCustomerVeto: () => ({ mutate: mocks.lift }),
}));
// El DataGrid de MUI no maqueta columnas en jsdom: se renderiza cada celda tal cual.
vi.mock('../../common/components/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  DataTable: ({ rows, columns }: { rows: Customer[]; columns: GridColDef<Customer>[] }) => (
    <div>
      {rows.map((row) => (
        <div key={row.customer_id}>
          {columns.map((column) => (
            <div key={column.field}>{column.renderCell?.({ row } as GridRenderCellParams<Customer>)}</div>
          ))}
        </div>
      ))}
    </div>
  ),
}));
vi.mock('./components/CustomerFormModal', () => ({ CustomerFormModal: () => null }));
vi.mock('./components/FindCustomerByUserModal', () => ({ FindCustomerByUserModal: () => null }));

import { Customers } from './Customers';

const CUSTOMER = {
  customer_id: '1',
  user_id: 'u-1',
  createdAt: '2026-06-01T10:00:00Z',
  user: { full_name: 'Ana Pérez', email: 'ana@mail.com', phone_number: '3764000', blocked: false, addresses: [] },
} as unknown as Customer;

afterEach(() => {
  session.readOnly = false;
  session.canManage = true;
  session.vetoed = false;
  cleanup();
  vi.clearAllMocks();
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <Customers />
    </MemoryRouter>,
  );

describe('Clientes: fila de acciones', () => {
  it('muestra Ver y Editar con ícono y Dar de baja en el ⋯', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Ver Ana Pérez' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar Ana Pérez' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de Ana Pérez' }));
    expect(screen.getByRole('menuitem', { name: 'Dar de baja' })).toBeInTheDocument();
  });

  it('Dar de baja pide confirmación: si se cancela no se da de baja, si se acepta sí', async () => {
    const answer = { resolve: (_value: boolean) => {} };
    mocks.confirm.mockImplementation(() => new Promise<boolean>((resolve) => (answer.resolve = resolve)));
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de Ana Pérez' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Dar de baja' }));
    expect(mocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        confirmText: 'Dar de baja',
        danger: true,
        text: expect.stringContaining('de esta distribuidora') as string,
      }),
    );
    expect(mocks.mutate).not.toHaveBeenCalled();
    await act(() => Promise.resolve(answer.resolve(false)));
    expect(mocks.mutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de Ana Pérez' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Dar de baja' }));
    await act(() => Promise.resolve(answer.resolve(true)));
    expect(mocks.mutate).toHaveBeenCalledWith('1', expect.anything());
  });
});

/** El 409 como llega de la API: pasa por `toApiError`, igual que en la app. */
const conflict = (code: string) => {
  const error = new AxiosError('fallo');
  error.response = {
    status: 409,
    data: { message: 'texto del back', code },
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
  };
  return error;
};

describe('Clientes: veto', () => {
  const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Más acciones de Ana Pérez' }));

  it('Vetar pide el motivo en un diálogo y lo manda a la API', async () => {
    renderPage();
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Vetar' }));
    expect(await screen.findByRole('heading', { name: '¿Vetar al cliente?' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: /Motivo del veto/ }), {
      target: { value: '  Amenazó al chofer  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Vetar' }));
    expect(mocks.veto).toHaveBeenCalledWith({ id: '1', body: { reason: 'Amenazó al chofer' } }, expect.anything());
  });

  it('sin motivo no se puede vetar: el botón queda apagado y no llama a la API', async () => {
    renderPage();
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Vetar' }));
    await screen.findByRole('heading', { name: '¿Vetar al cliente?' });
    fireEvent.click(screen.getByRole('button', { name: /Vetar/ }));
    expect(mocks.veto).not.toHaveBeenCalled();
  });

  it('un rechazo del back (ya vetado) se muestra en el diálogo y no se da por vetado', async () => {
    mocks.veto.mockImplementation((_vars: unknown, handlers: { onError: (e: unknown) => void }) =>
      handlers.onError(toApiError(conflict('CUSTOMER_ALREADY_VETOED'))),
    );
    renderPage();
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Vetar' }));
    await screen.findByRole('heading', { name: '¿Vetar al cliente?' });
    fireEvent.change(screen.getByRole('textbox', { name: /Motivo del veto/ }), { target: { value: 'Motivo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vetar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Este cliente ya está vetado');
    expect(screen.getByRole('heading', { name: '¿Vetar al cliente?' })).toBeInTheDocument();
  });

  it('un cliente vetado lleva el chip «Vetado» y ofrece Levantar veto con confirmación', async () => {
    session.vetoed = true;
    mocks.confirm.mockResolvedValue(true);
    renderPage();
    expect(screen.getByText('Vetado')).toBeInTheDocument();
    openMenu();
    expect(screen.queryByRole('menuitem', { name: 'Vetar' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Levantar veto' }));
    expect(mocks.confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmText: 'Levantar veto' }));
    await waitFor(() => expect(mocks.lift).toHaveBeenCalledWith('1', expect.anything()));
  });

  it('si se cancela la confirmación no se levanta el veto', async () => {
    session.vetoed = true;
    mocks.confirm.mockResolvedValue(false);
    renderPage();
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Levantar veto' }));
    await act(() => Promise.resolve());
    expect(mocks.lift).not.toHaveBeenCalled();
  });

  it('el administrador general en modo soporte ve el chip pero ninguna acción de veto', () => {
    session.readOnly = true;
    session.vetoed = true;
    renderPage();
    expect(screen.getByText('Vetado')).toBeInTheDocument();
    openMenu();
    expect(screen.queryByRole('menuitem', { name: /Vetar|Levantar veto/ })).not.toBeInTheDocument();
  });

  it('sin el permiso «Gestionar los clientes» la acción se ve apagada, con el motivo', () => {
    session.canManage = false;
    renderPage();
    openMenu();
    const item = screen.getByRole('menuitem', { name: /Vetar/ });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(item);
    expect(screen.queryByRole('heading', { name: '¿Vetar al cliente?' })).not.toBeInTheDocument();
  });
});
