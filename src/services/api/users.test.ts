import { beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env';

const http = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock('./httpClient', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), http }));

import { listRemovedUsers, restoreUser } from './users';

beforeEach(() => {
  vi.resetAllMocks();
});

describe('restaurar una baja (API v3)', () => {
  it('es POST /users/:id/restore en la v3, sin cuerpo', async () => {
    http.post.mockResolvedValue({ data: { user_id: 'u-1', deletedAt: null } });
    await expect(restoreUser('u-1')).resolves.toEqual({ user_id: 'u-1', deletedAt: null });
    expect(http.post).toHaveBeenCalledWith('/users/u-1/restore', undefined, { baseURL: env.apiUrlV3 });
  });
});

describe('bajas de choferes y administradores (API v3)', () => {
  it('es GET /users/removed en la v3 con página, límite, búsqueda y rol', async () => {
    http.get.mockResolvedValue({ data: { items: [], total: 0, page: 2, limit: 10 } });
    await expect(listRemovedUsers({ page: 2, limit: 10, search: 'ana', role: 'admin' })).resolves.toEqual({
      items: [],
      total: 0,
    });
    expect(http.get).toHaveBeenCalledWith('/users/removed', {
      baseURL: env.apiUrlV3,
      params: { page: 2, limit: 10, search: 'ana', role: 'admin' },
    });
  });

  it('una búsqueda vacía no viaja y los textos ausentes quedan en null', async () => {
    http.get.mockResolvedValue({
      data: {
        items: [
          {
            id: 'u-1',
            fullName: 'Ana',
            email: null,
            phoneNumber: null,
            role: 'delivery',
            removedAt: '2026-11-20T15:00:00Z',
            removedBy: null,
            employeeId: null,
            canRestore: false,
            restoreBlockedReason: 'PLAN_LIMIT_REACHED',
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
      },
    });
    const { items } = await listRemovedUsers({ page: 1, limit: 10, search: '' });
    expect(http.get).toHaveBeenCalledWith('/users/removed', {
      baseURL: env.apiUrlV3,
      params: { page: 1, limit: 10, search: undefined, role: undefined },
    });
    expect(items[0]).toMatchObject({ fullName: 'Ana', email: null, photoUrl: null, employeeId: null, removedBy: null });
    expect(items[0].restoreBlockedReason).toBe('PLAN_LIMIT_REACHED');
  });
});
