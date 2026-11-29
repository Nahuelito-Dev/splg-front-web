import { beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('./httpClient', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), http }));

import {
  liftCustomerVeto,
  listCustomerVetos,
  listRemovedCustomers,
  vetoCustomer,
  removeCustomerFromDistributor,
  restoreCustomerInDistributor,
} from './customers';

beforeEach(() => {
  vi.resetAllMocks();
});

describe('clientes de la distribuidora (API v2)', () => {
  it('la baja es DELETE /customers/:id/distributor en la v2, nunca el borrado global', async () => {
    http.delete.mockResolvedValue({ data: { message: 'ok' } });
    await expect(removeCustomerFromDistributor('c-1')).resolves.toEqual({ message: 'ok' });
    expect(http.delete).toHaveBeenCalledWith('/customers/c-1/distributor', { baseURL: env.apiUrlV2 });
  });

  it('la reactivación es POST /customers/:id/distributor en la v2', async () => {
    http.post.mockResolvedValue({ data: { message: 'ok' } });
    await restoreCustomerInDistributor('c-1');
    expect(http.post).toHaveBeenCalledWith('/customers/c-1/distributor', undefined, { baseURL: env.apiUrlV2 });
  });

  it('los dados de baja se piden a GET /customers/removed en la v2, con la búsqueda como term', async () => {
    http.get.mockResolvedValue({ data: [{ customer_id: 'c-1' }], headers: { 'x-total-count': '1' } });
    const page = await listRemovedCustomers({ page: 0, pageSize: 10 }, 'ana');
    expect(http.get).toHaveBeenCalledWith(
      '/customers/removed',
      expect.objectContaining({ baseURL: env.apiUrlV2, params: expect.objectContaining({ term: 'ana' }) as unknown }),
    );
    expect(page.total).toBe(1);
  });
});

describe('veto de clientes (API v3)', () => {
  it('vetar es POST /customers/:id/veto en la v3 con el motivo en el cuerpo', async () => {
    http.post.mockResolvedValue({ data: { vetoId: 'v-1' } });
    await expect(vetoCustomer('c-1', { reason: 'Amenazó al chofer' })).resolves.toEqual({ vetoId: 'v-1' });
    expect(http.post).toHaveBeenCalledWith(
      '/customers/c-1/veto',
      { reason: 'Amenazó al chofer' },
      { baseURL: env.apiUrlV3 },
    );
  });

  it('levantar es DELETE /customers/:id/veto en la v3', async () => {
    http.delete.mockResolvedValue({ data: { vetoId: 'v-1', liftedAt: '2026-11-26T10:00:00Z' } });
    await liftCustomerVeto('c-1');
    expect(http.delete).toHaveBeenCalledWith('/customers/c-1/veto', { baseURL: env.apiUrlV3 });
  });

  it('la historia es GET /customers/:id/vetos en la v3', async () => {
    http.get.mockResolvedValue({ data: [{ vetoId: 'v-1' }] });
    await expect(listCustomerVetos('c-1')).resolves.toEqual([{ vetoId: 'v-1' }]);
    expect(http.get).toHaveBeenCalledWith('/customers/c-1/vetos', { baseURL: env.apiUrlV3 });
  });
});
