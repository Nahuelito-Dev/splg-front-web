import { beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env';

const http = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('./httpClient', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), http }));

import { restoreUser } from './users';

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
