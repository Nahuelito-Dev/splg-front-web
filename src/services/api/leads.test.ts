import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('./httpClient', () => ({ http }));

import axios from 'axios';
import { exportLeads, listLeads } from './leads';

/** El pedido tal como sale por la red. */
const queryEnviada = () => {
  const [url, config] = http.get.mock.calls[0] as [string, { params: object }];
  return decodeURIComponent(axios.getUri({ url, params: config.params }));
};

beforeEach(() => {
  http.get.mockReset().mockResolvedValue({ data: {} });
});

describe('filtros de leads', () => {
  it('manda los estados y los orígenes separados por coma, como los espera la API', async () => {
    await listLeads({ status: ['new', 'contacted'], source: ['landing_form'], limit: 1, offset: 0 });
    expect(queryEnviada()).toBe('/platform/leads?limit=1&offset=0&status=new,contacted&source=landing_form');
  });

  it('sin estados ni orígenes no manda el filtro', async () => {
    await listLeads({ status: [], q: 'gas', limit: 20, offset: 0 });
    expect(queryEnviada()).toBe('/platform/leads?q=gas&limit=20&offset=0');
  });

  it('la exportación usa los mismos filtros', async () => {
    await exportLeads({ status: ['new', 'contacted'] }, 'csv');
    expect(queryEnviada()).toBe('/platform/leads/export?status=new,contacted&format=csv');
  });
});
