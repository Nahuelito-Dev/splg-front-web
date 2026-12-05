import { describe, expect, it } from 'vitest';
import type { PlatformTemplate } from '../../../services/api/types';
import {
  activeLabel,
  emptyTemplate,
  formatPayload,
  itemCountLabel,
  MAP_HEIGHT,
  MAP_WIDTH,
  parsePayload,
  PAYLOAD_EXAMPLE,
  templateSchema,
  toTemplateBody,
  valuesOfTemplate,
  zoneShapes,
} from './templateRules';

describe('reglas de plantillas', () => {
  it('cuenta en singular y plural según el tipo', () => {
    expect(itemCountLabel('catalog', 1)).toBe('1 producto');
    expect(itemCountLabel('coverage_zones', 2)).toBe('2 zonas');
    expect(itemCountLabel('process_params', 1)).toBe('1 proceso');
  });

  it('la etiqueta de activa o inactiva', () => {
    expect(activeLabel({ isActive: true })).toEqual({ text: 'Activa', tone: 'success' });
    expect(activeLabel({ isActive: false }).text).toBe('Inactiva');
  });

  it('el contenido tiene que ser un objeto JSON', () => {
    expect(parsePayload('{"items":[]}')).toEqual({ items: [] });
    expect(parsePayload('[1]')).toBeNull();
    expect(parsePayload('"x"')).toBeNull();
    expect(parsePayload('{mal')).toBeNull();
  });

  it('el alta arranca con un ejemplo del tipo y es válida al ponerle nombre', () => {
    const values = { ...emptyTemplate('coverage_zones'), name: 'Zonas base' };
    expect(parsePayload(values.payload)).toEqual(PAYLOAD_EXAMPLE.coverage_zones);
    expect(templateSchema.safeParse(values).success).toBe(true);
    expect(emptyTemplate().kind).toBe('catalog');
  });

  it('valida el nombre, la región y la forma del contenido', () => {
    const paths = (over: object) => {
      const result = templateSchema.safeParse({ ...emptyTemplate(), name: 'Catálogo', ...over });
      return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
    };
    expect(paths({})).toEqual([]);
    expect(paths({ name: 'x', region: 'y', payload: '[]' })).toEqual(['name', 'region', 'payload']);
    expect(paths({ name: 'a'.repeat(81) })).toEqual(['name']);
  });

  it('arma el cuerpo: recorta, la región vacía es null y el contenido va como objeto', () => {
    expect(
      toTemplateBody({
        kind: 'catalog',
        name: '  Catálogo   base ',
        region: '  ',
        isActive: false,
        payload: '{"items":[{"type":"A","weight":10,"price":1}]}',
      }),
    ).toEqual({
      kind: 'catalog',
      name: 'Catálogo base',
      region: null,
      isActive: false,
      payload: { items: [{ type: 'A', weight: 10, price: 1 }] },
    });
    expect(toTemplateBody({ ...emptyTemplate(), name: 'Xy', region: ' Posadas ', payload: 'mal' })).toMatchObject({
      region: 'Posadas',
      payload: {},
    });
  });

  it('los valores de una plantilla existente', () => {
    const template = {
      kind: 'process_params',
      name: 'Procesos',
      region: null,
      isActive: true,
      payload: { processes: {} },
    } as unknown as PlatformTemplate;
    expect(valuesOfTemplate(template)).toEqual({
      kind: 'process_params',
      name: 'Procesos',
      region: '',
      isActive: true,
      payload: formatPayload({ processes: {} }),
    });
  });
});

describe('zoneShapes', () => {
  const zone = (name: string, polygon: number[][], color: string | null = null) => ({
    name,
    polygon,
    color,
    label: null,
  });

  it('sin zonas no dibuja nada', () => {
    expect(zoneShapes([])).toEqual([]);
  });

  it('escala las zonas dentro del recuadro, con el norte arriba', () => {
    const shapes = zoneShapes([
      zone('Oeste', [
        [-56, -27],
        [-55, -27],
        [-55, -28],
      ]),
      zone(
        'Este',
        [
          [-54, -27.5],
          [-53, -27.5],
          [-53, -28],
        ],
        '#FF7A00',
      ),
    ]);
    expect(shapes.map((shape) => [shape.name, shape.color])).toEqual([
      ['Oeste', null],
      ['Este', '#FF7A00'],
    ]);
    const points = shapes.flatMap((shape) => shape.points.split(' ').map((pair) => pair.split(',').map(Number)));
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(MAP_WIDTH);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(MAP_HEIGHT);
    }
    // El vértice más al norte y al oeste queda arriba a la izquierda.
    const [x0, y0] = points[0];
    expect(x0).toBe(Math.min(...points.map(([x]) => x)));
    expect(y0).toBe(Math.min(...points.map(([, y]) => y)));
  });

  it('un solo punto no divide por cero', () => {
    const [shape] = zoneShapes([zone('Punto', [[-55, -27]])]);
    expect(shape.points.split(',').map(Number).every(Number.isFinite)).toBe(true);
  });
});
