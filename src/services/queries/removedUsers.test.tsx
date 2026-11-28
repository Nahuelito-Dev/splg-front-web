import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RemovedUser } from '../api/users';

const api = vi.hoisted(() => ({ list: vi.fn(), restore: vi.fn() }));
vi.mock('../api/users', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listRemovedUsers: api.list,
  restoreUser: api.restore,
}));

import { queryKeys } from './queryKeys';
import { useRemovedUsers, useRestoreUser } from './users';

const removed = (id: string): RemovedUser => ({
  id,
  fullName: `Persona ${id}`,
  email: null,
  phoneNumber: null,
  role: 'delivery',
  photoUrl: null,
  removedAt: '2026-11-20T15:00:00Z',
  removedBy: null,
  employeeId: null,
  canRestore: true,
  restoreBlockedReason: null,
});

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  vi.clearAllMocks();
});
afterEach(cleanup);

const ROOTS = [
  queryKeys.users.all,
  queryKeys.customers.all,
  queryKeys.deliveries.all,
  queryKeys.admins.all,
  queryKeys.employees.all,
];

describe('useRestoreUser', () => {
  it('al restaurar invalida usuarios, clientes, choferes, admins y legajos', async () => {
    api.restore.mockResolvedValue({});
    const spy = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useRestoreUser(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync('u-1');
    });
    expect(api.restore).toHaveBeenCalledWith('u-1');
    const invalidated = spy.mock.calls.map(([filters]) => filters?.queryKey);
    for (const root of ROOTS) expect(invalidated).toContainEqual(root);
  });

  it('también invalida si la restauración falla (la lista pudo haber quedado vieja)', async () => {
    api.restore.mockRejectedValue(new Error('409'));
    const spy = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useRestoreUser(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync('u-1').catch(() => undefined);
    });
    expect(spy).toHaveBeenCalledTimes(ROOTS.length);
  });

  it('un restore exitoso refetchea la lista de bajas y la fila desaparece', async () => {
    let rows = [removed('u-1'), removed('u-2')];
    api.list.mockImplementation(() => Promise.resolve({ items: rows, total: rows.length }));
    api.restore.mockImplementation((id: string) => {
      rows = rows.filter((row) => row.id !== id);
      return Promise.resolve({});
    });
    const Probe = () => {
      const list = useRemovedUsers({ page: 1, limit: 10 });
      const restore = useRestoreUser();
      return (
        <div>
          <ul>
            {(list.data?.items ?? []).map((row) => (
              <li key={row.id}>{row.fullName}</li>
            ))}
          </ul>
          <button type="button" onClick={() => restore.mutate('u-1')}>
            restaurar
          </button>
        </div>
      );
    };
    render(<Probe />, { wrapper });
    await screen.findByText('Persona u-1');
    screen.getByRole('button', { name: 'restaurar' }).click();
    await waitFor(() => expect(screen.queryByText('Persona u-1')).not.toBeInTheDocument());
    expect(screen.getByText('Persona u-2')).toBeInTheDocument();
    expect(api.list).toHaveBeenCalledTimes(2);
  });
});
