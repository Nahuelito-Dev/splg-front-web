import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('./httpClient', () => ({ http }));

import { env } from '../../config/env';
import { listOfferedTemplates, TEMPLATES_PAGE_MAX } from './onboarding';

const V3 = { baseURL: env.apiUrlV3 };

const template = (kind: string, n: number) => ({ templateId: `${kind}-${n}`, kind, name: `${kind} ${n}` });

beforeEach(() => {
  http.get.mockReset();
});

describe('plantillas que ofrece el alta', () => {
  it('las pide por tipo y recorre todas las páginas: con más de 100 de un tipo no queda ninguna afuera', async () => {
    const catalogs = Array.from({ length: 130 }, (_, i) => template('catalog', i));
    http.get.mockImplementation((_url: string, { params }: { params: { kind: string; offset: number } }) => {
      const all = params.kind === 'catalog' ? catalogs : [template(params.kind, 0)];
      return Promise.resolve({
        data: { data: all.slice(params.offset, params.offset + TEMPLATES_PAGE_MAX), total: all.length },
      });
    });

    const offered = await listOfferedTemplates();

    expect(offered).toHaveLength(132);
    expect(offered.map((t) => t.templateId)).toContain('catalog-129');
    expect(offered.map((t) => t.kind)).toEqual(expect.arrayContaining(['coverage_zones', 'process_params']));
    expect(http.get).toHaveBeenCalledTimes(4);
    expect(http.get).toHaveBeenCalledWith('/platform/templates', {
      ...V3,
      params: { limit: 100, offset: 100, kind: 'catalog', includeInactive: undefined },
    });
    for (const kind of ['coverage_zones', 'process_params']) {
      expect(http.get).toHaveBeenCalledWith('/platform/templates', {
        ...V3,
        params: { limit: 100, offset: 0, kind, includeInactive: undefined },
      });
    }
  });

  it('un tipo sin plantillas pide una sola página; una página vacía corta aunque el total diga otra cosa', async () => {
    http.get.mockResolvedValue({ data: { data: [], total: 5 } });
    expect(await listOfferedTemplates()).toEqual([]);
    expect(http.get).toHaveBeenCalledTimes(3);
  });
});
