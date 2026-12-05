import { z } from 'zod';
import type { TemplateKind } from '../../../services/api/onboarding';
import type { CreatePlatformTemplateBody, PlatformTemplate, TemplatePreviewZone } from '../../../services/api/types';
import type { Label } from '../../../utils/statusLabels';

export const TEMPLATE_KINDS: readonly TemplateKind[] = ['catalog', 'coverage_zones', 'process_params'];

export const KIND_LABEL: Record<TemplateKind, string> = {
  catalog: 'Catálogo',
  coverage_zones: 'Zonas de cobertura',
  process_params: 'Parámetros de procesos',
};

/** «3 productos», «1 zona», «2 procesos». */
export const itemCountLabel = (kind: TemplateKind, count: number): string => {
  const [one, many] = {
    catalog: ['producto', 'productos'],
    coverage_zones: ['zona', 'zonas'],
    process_params: ['proceso', 'procesos'],
  }[kind];
  return `${count.toLocaleString('es-AR')} ${count === 1 ? one : many}`;
};

export const activeLabel = (template: Pick<PlatformTemplate, 'isActive'>): Label =>
  template.isActive ? { text: 'Activa', tone: 'success' } : { text: 'Inactiva', tone: 'neutral' };

/** Un ejemplo válido de cada tipo, para arrancar la carga sin recordar la forma del contenido. */
export const PAYLOAD_EXAMPLE: Record<TemplateKind, object> = {
  catalog: {
    items: [
      { type: 'Garrafa 10 kg', weight: 10, price: 15000, container_price: 45000 },
      { type: 'Garrafa 15 kg', weight: 15, price: 21500 },
    ],
  },
  coverage_zones: {
    zones: [
      {
        name: 'Centro',
        polygon: [
          [-55.905, -27.362],
          [-55.885, -27.362],
          [-55.885, -27.378],
          [-55.905, -27.378],
        ],
      },
    ],
  },
  process_params: { processes: { fleet_planner: { cronHour: 4 } } },
};

export const PAYLOAD_HINT: Record<TemplateKind, string> = {
  catalog:
    'De 1 a 50 productos sin repetir el nombre: type, weight (kg), price y, opcionales, container_price y description. El stock arranca en 0.',
  coverage_zones:
    'De 1 a 30 zonas sin repetir el nombre: name, polygon (vértices [longitud, latitud]) y, opcionales, label y color.',
  process_params: 'Por proceso, los parámetros que cambian respecto del valor por omisión.',
};

export const formatPayload = (payload: unknown): string => JSON.stringify(payload, null, 2);

/** El contenido escrito, como objeto; `null` si no es un objeto JSON. */
export const parsePayload = (text: string): Record<string, unknown> | null => {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

export const TEMPLATE_NAME_MIN = 2;
export const TEMPLATE_NAME_MAX = 80;

const text = (label: string, required: boolean) =>
  z
    .string()
    .trim()
    .refine(
      (value) =>
        (!required && value === '') || (value.length >= TEMPLATE_NAME_MIN && value.length <= TEMPLATE_NAME_MAX),
      `${label} tiene que tener entre ${TEMPLATE_NAME_MIN} y ${TEMPLATE_NAME_MAX} caracteres`,
    );

/** Las reglas de forma; el contenido lo valida el back con las reglas del recurso (400 con un mensaje por campo). */
export const templateSchema = z.object({
  kind: z.enum(['catalog', 'coverage_zones', 'process_params']),
  name: text('El nombre', true),
  region: text('La región', false),
  isActive: z.boolean(),
  payload: z.string().refine((value) => parsePayload(value) !== null, 'Tiene que ser un objeto JSON válido'),
});

export type TemplateValues = z.infer<typeof templateSchema>;

export const emptyTemplate = (kind: TemplateKind = 'catalog'): TemplateValues => ({
  kind,
  name: '',
  region: '',
  isActive: true,
  payload: formatPayload(PAYLOAD_EXAMPLE[kind]),
});

export const valuesOfTemplate = (template: PlatformTemplate): TemplateValues => ({
  kind: template.kind,
  name: template.name,
  region: template.region ?? '',
  isActive: template.isActive,
  payload: formatPayload(template.payload),
});

export const toTemplateBody = (values: TemplateValues): CreatePlatformTemplateBody => ({
  kind: values.kind,
  name: values.name.trim().replace(/\s+/g, ' '),
  region: values.region.trim().replace(/\s+/g, ' ') || null,
  isActive: values.isActive,
  payload: parsePayload(values.payload) ?? {},
});

export const MAP_WIDTH = 320;
export const MAP_HEIGHT = 200;
const MAP_PADDING = 12;

/** Los polígonos a escala dentro del recuadro (longitud → x, latitud → y hacia arriba). */
export const zoneShapes = (zones: TemplatePreviewZone[]): { name: string; points: string; color: string | null }[] => {
  const all = zones.flatMap((zone) => zone.polygon);
  if (all.length === 0) return [];
  const xs = all.map(([lng]) => lng);
  const ys = all.map(([, lat]) => lat);
  const minX = Math.min(...xs);
  const maxY = Math.max(...ys);
  const spanX = Math.max(...xs) - minX || 1;
  const spanY = maxY - Math.min(...ys) || 1;
  const scale = Math.min((MAP_WIDTH - MAP_PADDING * 2) / spanX, (MAP_HEIGHT - MAP_PADDING * 2) / spanY);
  const offsetX = (MAP_WIDTH - spanX * scale) / 2;
  const offsetY = (MAP_HEIGHT - spanY * scale) / 2;
  return zones.map((zone) => ({
    name: zone.name,
    color: zone.color,
    points: zone.polygon
      .map(
        ([lng, lat]) => `${(offsetX + (lng - minX) * scale).toFixed(1)},${(offsetY + (maxY - lat) * scale).toFixed(1)}`,
      )
      .join(' '),
  }));
};
