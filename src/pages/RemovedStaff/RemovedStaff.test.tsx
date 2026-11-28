import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { GridColDef, GridRenderCellParams } from '@mui/x-data-grid';
import { MemoryRouter } from 'react-router-dom';
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toApiError } from '../../services/api/errors';
import type { RemovedUser } from '../../services/api/users';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  confirm: vi.fn(),
  mutate: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  perms: { delivery: true, admin: true, known: true },
  session: { needsDistributor: false, operateHint: undefined as string | undefined },
}));

vi.mock('../../hooks', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  usePermissions: () => mocks.session,
  usePermiso: (code: string) => ({
    allowed: code === 'personal.gestionar' ? mocks.perms.delivery : mocks.perms.admin,
    known: mocks.perms.known,
  }),
}));
vi.mock('../../services/queries/users', () => ({
  useRemovedUsers: (...args: unknown[]) => mocks.list(...args) as unknown,
  useRestoreUser: () => ({ mutate: mocks.mutate }),
}));
vi.mock('../../utils/notifications', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  confirm: mocks.confirm,
  notify: { success: mocks.success, error: mocks.error },
}));
// El DataGrid de MUI no maqueta columnas en jsdom: se renderiza cada celda tal cual.
vi.mock('../../common/components/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  DataTable: ({
    rows,
    columns,
    empty,
    loading,
  }: {
    rows: RemovedUser[];
    columns: GridColDef<RemovedUser>[];
    empty: ReactNode;
    loading: boolean;
  }) =>
    loading ? (
      <div role="status">Cargando bajas</div>
    ) : rows.length === 0 ? (
      empty
    ) : (
      <div>
        {rows.map((row) => (
          <div key={row.id}>
            {columns.map((column) => (
              <div key={column.field}>
                {column.renderCell
                  ? column.renderCell({ row } as GridRenderCellParams<RemovedUser>)
                  : (column.valueGetter as ((p: { row: RemovedUser }) => ReactNode) | undefined)?.({ row })}
              </div>
            ))}
          </div>
        ))}
      </div>
    ),
}));

import { RemovedStaff } from './RemovedStaff';

const user = (over: Partial<RemovedUser> = {}): RemovedUser => ({
  id: 'u-1',
  fullName: 'Ana Pérez',
  email: 'ana@mail.com',
  phoneNumber: '+5491100000001',
  role: 'delivery',
  photoUrl: null,
  removedAt: '2026-11-20T15:00:00Z',
  removedBy: { id: 'a-1', fullName: 'Admin Uno' },
  employeeId: 'e-1',
  canRestore: true,
  restoreBlockedReason: null,
  ...over,
});

const axiosError = (status: number, code: string) =>
  new AxiosError('fail', String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { statusCode: status, message: 'texto del back', code },
  });

const page = (items: RemovedUser[]) => ({ data: { items, total: items.length }, isFetching: false, error: null });
const renderPage = (url = '/staff/removed') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <RemovedStaff />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.perms = { delivery: true, admin: true, known: true };
  mocks.session = { needsDistributor: false, operateHint: undefined };
  mocks.list.mockReturnValue(page([user()]));
  mocks.confirm.mockResolvedValue(true);
});
afterEach(cleanup);

describe('Personal dado de baja: lista', () => {
  it('muestra quién, cuándo y por quién se dio de baja', () => {
    renderPage();
    expect(screen.getByText('Ana Pérez')).toBeInTheDocument();
    expect(screen.getByText('ana@mail.com')).toBeInTheDocument();
    expect(screen.getByText('Chofer')).toBeInTheDocument();
    expect(screen.getByText(/por Admin Uno/)).toBeInTheDocument();
  });

  it('pide la primera página sin rol cuando ve los dos', () => {
    renderPage();
    expect(mocks.list).toHaveBeenCalledWith(
      { page: 1, limit: 10, search: undefined, role: undefined },
      { enabled: true },
    );
  });

  it('con los dos roles ofrece el filtro por rol y lo manda a la API', () => {
    renderPage('/staff/removed?role=admin&page=3');
    expect(screen.getByLabelText('Rol')).toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledWith(
      { page: 3, limit: 10, search: undefined, role: 'admin' },
      { enabled: true },
    );
  });

  it('con un solo rol visible no hay filtro y se pide ese rol', () => {
    mocks.perms = { delivery: true, admin: false, known: true };
    renderPage('/staff/removed?role=admin');
    expect(screen.queryByLabelText('Rol')).not.toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledWith(
      { page: 1, limit: 10, search: undefined, role: 'delivery' },
      { enabled: true },
    );
  });

  it('cargando muestra el estado de carga', () => {
    mocks.list.mockReturnValue({ data: undefined, isFetching: true, error: null });
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Cargando bajas');
  });

  it('sin bajas dice que no hay', () => {
    mocks.list.mockReturnValue(page([]));
    renderPage();
    expect(screen.getByText('No hay bajas')).toBeInTheDocument();
  });

  it('sin resultados de una búsqueda lo dice distinto', () => {
    mocks.list.mockReturnValue(page([]));
    renderPage('/staff/removed?q=zzz');
    expect(screen.getByText('Sin resultados')).toBeInTheDocument();
  });

  it('un error de la API se muestra con su texto y permite reintentar', () => {
    const refetch = vi.fn();
    mocks.list.mockReturnValue({
      data: undefined,
      isFetching: false,
      error: toApiError(axiosError(500, 'X')),
      refetch,
    });
    renderPage();
    expect(screen.getByText('No se pudo cargar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('un 403 de la API se explica como falta de permiso', () => {
    mocks.list.mockReturnValue({
      data: undefined,
      isFetching: false,
      error: toApiError(axiosError(403, 'PERMISSION_DENIED')),
    });
    renderPage();
    expect(screen.getByText('No tenés permiso para ver las bajas')).toBeInTheDocument();
  });

  it('sin ningún permiso no consulta y lo explica', () => {
    mocks.perms = { delivery: false, admin: false, known: true };
    renderPage();
    expect(screen.getByText('No tenés permiso para ver las bajas')).toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledWith(expect.anything(), { enabled: false });
  });

  it('el administrador general sin empresa elegida no consulta', () => {
    mocks.session = { needsDistributor: true, operateHint: 'Elegí una distribuidora con «Ver como»' };
    renderPage();
    expect(screen.getByText('Elegí una distribuidora')).toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledWith(expect.anything(), { enabled: false });
  });
});

describe('Personal dado de baja: restaurar', () => {
  it('confirma explicando qué vuelve y restaura', async () => {
    mocks.mutate.mockImplementation((_id: string, handlers: { onSuccess: () => void }) => handlers.onSuccess());
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar a Ana Pérez' }));
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledWith('u-1', expect.anything()));
    expect(mocks.confirm).toHaveBeenCalledWith({
      title: '¿Restaurar al chofer?',
      text: expect.stringContaining('legajo') as string,
      confirmText: 'Restaurar',
    });
    expect(mocks.success).toHaveBeenCalledWith(expect.stringContaining('Ana Pérez'));
  });

  it('si no confirma no restaura', async () => {
    mocks.confirm.mockResolvedValue(false);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar a Ana Pérez' }));
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it('con canRestore falso queda apagado con el motivo y no restaura', () => {
    mocks.list.mockReturnValue(page([user({ canRestore: false, restoreBlockedReason: 'PLAN_LIMIT_REACHED' })]));
    renderPage();
    const button = screen.getByRole('button', { name: 'Restaurar a Ana Pérez' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('title', expect.stringContaining('plan ya llegó al máximo'));
    fireEvent.click(button);
    expect(mocks.confirm).not.toHaveBeenCalled();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it.each([
    [409, 'PLAN_LIMIT_REACHED', 'plan ya llegó al máximo'],
    [409, 'USER_RESTORE_CONFLICT', 'ya los usa otra cuenta activa'],
    [409, 'AUTH_ACCOUNT_MISSING', 'ya no existe en el servicio de ingreso'],
    [409, 'USER_NOT_DELETED', 'no está dada de baja'],
    [503, 'AUTH_PROVIDER_UNAVAILABLE', 'reintentá'],
    [404, 'NOT_FOUND', 'se actualizó la lista'],
  ])('un %s %s se muestra y no se asume éxito', async (status, code, fragment) => {
    mocks.mutate.mockImplementation((_id: string, handlers: { onError: (e: unknown) => void }) =>
      handlers.onError(axiosError(status, code)),
    );
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar a Ana Pérez' }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalled());
    expect(mocks.success).not.toHaveBeenCalled();
    const [[shown]] = mocks.error.mock.calls as [[{ messages: string[] }]];
    expect(shown.messages.join(' ')).toContain(fragment);
  });

  it('mientras la restauración está en curso el botón queda en carga y no sale un segundo pedido', async () => {
    renderPage();
    const button = screen.getByRole('button', { name: 'Restaurar a Ana Pérez' });
    fireEvent.click(button);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'));
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(mocks.confirm).toHaveBeenCalledTimes(1);
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
  });

  it('al terminar (con éxito o con error) el botón vuelve a quedar disponible', async () => {
    mocks.mutate.mockImplementation(
      (_id: string, handlers: { onError: (e: unknown) => void; onSettled: () => void }) => {
        handlers.onError(axiosError(503, 'AUTH_PROVIDER_UNAVAILABLE'));
        handlers.onSettled();
      },
    );
    renderPage();
    const button = screen.getByRole('button', { name: 'Restaurar a Ana Pérez' });
    fireEvent.click(button);
    await waitFor(() => expect(mocks.error).toHaveBeenCalled());
    await waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(2));
  });

  it('si se cancela la confirmación el botón vuelve a quedar disponible', async () => {
    mocks.confirm.mockResolvedValue(false);
    renderPage();
    const button = screen.getByRole('button', { name: 'Restaurar a Ana Pérez' });
    fireEvent.click(button);
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    await waitFor(() => expect(button).not.toBeDisabled());
  });
});
