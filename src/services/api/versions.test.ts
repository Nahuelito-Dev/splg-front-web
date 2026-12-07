import { beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env';

const http = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock('./httpClient', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), http }));

import { createCoverageZone, deleteCoverageZone, getCoverageZone, updateCoverageZone } from './coverageZones';
import {
  getDelivery,
  getDeliveryByUserId,
  listActiveDeliveries,
  listDeliveries,
  setDeliveryEnabled,
} from './deliveries';
import { listConversationAssignees } from './inbox';

const V3 = { baseURL: env.apiUrlV3 };

beforeEach(() => {
  vi.resetAllMocks();
  http.get.mockResolvedValue({ data: [], headers: { 'x-total-count': '0' } });
});

describe('zonas de cobertura: alta y edición por la v3', () => {
  it('POST y PATCH van con la base de la v3', async () => {
    http.post.mockResolvedValue({ data: { coverage_zone_id: 'z1' } });
    http.patch.mockResolvedValue({ data: { coverage_zone_id: 'z1' } });
    await createCoverageZone({ name: 'Centro', polygon: [[0, 0]] } as never);
    await updateCoverageZone('z1', { priority: 3 });
    expect(http.post).toHaveBeenCalledWith('/coverage-zones', expect.anything(), V3);
    expect(http.patch).toHaveBeenCalledWith('/coverage-zones/z1', { priority: 3 }, V3);
  });

  it('la lectura y la baja siguen en la ruta de siempre', async () => {
    http.get.mockResolvedValue({ data: {} });
    http.delete.mockResolvedValue({});
    await getCoverageZone('z1');
    await deleteCoverageZone('z1');
    expect(http.get).toHaveBeenCalledWith('/coverage-zones/z1');
    expect(http.delete).toHaveBeenCalledWith('/coverage-zones/z1');
  });
});

describe('choferes: lecturas por la v3', () => {
  it('listado, activos, detalle y detalle por usuario usan la base de la v3', async () => {
    http.get.mockResolvedValue({ data: [], headers: { 'x-total-count': '0' } });
    await listDeliveries({ page: 0, pageSize: 10 });
    await listActiveDeliveries({ page: 0, pageSize: 10 });
    http.get.mockResolvedValue({ data: {} });
    await getDelivery('d1');
    await getDeliveryByUserId('u1');
    const llamadas = http.get.mock.calls as Array<[string, { baseURL?: string }]>;
    expect(llamadas.map(([url]) => url)).toEqual([
      '/delivery',
      '/delivery/active',
      '/delivery/d1',
      '/delivery/user/u1',
    ]);
    expect(llamadas.every(([, opciones]) => opciones.baseURL === env.apiUrlV3)).toBe(true);
  });

  it('habilitar sigue por la ruta de siempre', async () => {
    http.patch.mockResolvedValue({ data: {} });
    await setDeliveryEnabled('d1', false);
    expect(http.patch).toHaveBeenCalledWith('/delivery/d1/status', { isEnabled: false });
  });
});

describe('opciones de asignación del chat por la v3', () => {
  it('GET /conversations/:id/assignees con la base de la v3', async () => {
    http.get.mockResolvedValue({ data: { items: [{ userId: 'u', fullName: 'Ana', email: 'ana@x.com' }] } });
    const r = await listConversationAssignees('c1');
    expect(r.items[0].email).toBe('ana@x.com');
    expect(http.get).toHaveBeenCalledWith('/conversations/c1/assignees', V3);
  });
});
