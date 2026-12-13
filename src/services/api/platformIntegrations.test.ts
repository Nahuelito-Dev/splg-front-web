import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('./httpClient', () => ({ http }));

import { env } from '../../config/env';
import {
  getCompanyIntegrations,
  getIntegrationDetail,
  getIntegrations,
  listIntegrationEvents,
  probeIntegration,
} from './platformIntegrations';

const v3 = { baseURL: env.apiUrlV3 };

beforeEach(() => {
  http.get.mockReset().mockResolvedValue({ data: 'ok' });
  http.post.mockReset().mockResolvedValue({ data: 'ok' });
});

describe('salud de los servicios externos: una función por endpoint de la v3', () => {
  it('listado de servicios', async () => {
    await expect(getIntegrations()).resolves.toBe('ok');
    expect(http.get).toHaveBeenCalledWith('/platform/system/integrations', v3);
  });

  it('serie de un servicio con desde y empresa; los vacíos no viajan', async () => {
    await getIntegrationDetail('mercadopago', { from: '2026-12-12T00:00:00.000Z', to: '', distributorId: 'emp-1' });
    expect(http.get).toHaveBeenCalledWith('/platform/system/integrations/mercadopago', {
      ...v3,
      params: { from: '2026-12-12T00:00:00.000Z', to: undefined, distributorId: 'emp-1' },
    });
  });

  it('bitácora con resultado, sin vincular y paginado', async () => {
    await listIntegrationEvents('mercadopago', {
      from: '2026-12-12T00:00:00.000Z',
      outcome: 'error',
      linked: false,
      limit: 50,
      offset: 100,
    });
    expect(http.get).toHaveBeenCalledWith('/platform/system/integrations/mercadopago/events', {
      ...v3,
      params: {
        from: '2026-12-12T00:00:00.000Z',
        to: undefined,
        distributorId: undefined,
        outcome: 'error',
        linked: false,
        limit: 50,
        offset: 100,
      },
    });
  });

  it('bitácora sin filtros: ni resultado, ni empresa, ni vinculación', async () => {
    await listIntegrationEvents('s3', { outcome: '', distributorId: '', limit: 50, offset: 0 });
    expect(http.get).toHaveBeenCalledWith('/platform/system/integrations/s3/events', {
      ...v3,
      params: {
        from: undefined,
        to: undefined,
        distributorId: undefined,
        outcome: undefined,
        linked: undefined,
        limit: 50,
        offset: 0,
      },
    });
  });

  it('sondeo manual por POST', async () => {
    await probeIntegration('osrm');
    expect(http.post).toHaveBeenCalledWith('/platform/system/integrations/osrm/probe', undefined, v3);
  });

  it('servicios de una empresa', async () => {
    await getCompanyIntegrations('emp-1');
    expect(http.get).toHaveBeenCalledWith('/platform/companies/emp-1/integrations', v3);
  });
});
