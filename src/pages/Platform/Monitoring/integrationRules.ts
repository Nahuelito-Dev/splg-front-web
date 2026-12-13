import type { IntegrationEvent, IntegrationSeriesPoint, IntegrationSummary } from '../../../services/api/types';
import { formatElapsed } from '../../../utils/format';
import type { Label, Tone } from '../../../utils/statusLabels';

type State = IntegrationSummary['state'];

/** Cómo se dice el estado de un servicio externo. */
export const INTEGRATION_STATE: Record<State, Label> = {
  ok: { text: 'Funciona', tone: 'success' },
  degraded: { text: 'Con problemas', tone: 'warn' },
  down: { text: 'Caída', tone: 'danger' },
  unknown: { text: 'Sin datos', tone: 'neutral' },
  not_configured: { text: 'Sin configurar', tone: 'neutral' },
};

export const INTEGRATION_OUTCOME: Record<IntegrationEvent['outcome'], Label> = {
  ok: { text: 'Correcto', tone: 'success' },
  invalid_signature: { text: 'Firma inválida', tone: 'danger' },
  duplicate: { text: 'Duplicado', tone: 'neutral' },
  ignored: { text: 'Ignorado', tone: 'neutral' },
  error: { text: 'Error', tone: 'danger' },
  timeout: { text: 'Plazo vencido', tone: 'warn' },
};

export const INTEGRATION_EVENT_KIND: Record<IntegrationEvent['kind'], string> = {
  webhook_received: 'Aviso recibido',
  call_failed: 'Llamada fallida',
  fallback: 'Respaldo',
  credential_rejected: 'Credencial rechazada',
  probe_failed: 'Sondeo fallido',
  probe_recovered: 'Sondeo recuperado',
  reprocessed: 'Reprocesado',
};

/** Qué se le pidió al servicio, dicho para quien opera; una operación nueva que el panel no conoce sale con su código. */
const OPERATION_LABEL: Record<string, string> = {
  payment_get: 'Consultar un pago',
  payment_search: 'Buscar pagos',
  preference_create: 'Crear un link de pago',
  preference_update: 'Actualizar un link de pago',
  refund_create: 'Devolver un pago',
  chargeback_get: 'Consultar un contracargo',
  report_request: 'Pedir un reporte',
  report_list: 'Listar reportes',
  report_download: 'Descargar un reporte',
  webhook_in: 'Aviso recibido',
  verify_token: 'Validar un ingreso',
  user_create: 'Crear una cuenta',
  user_get: 'Consultar una cuenta',
  user_update: 'Actualizar una cuenta',
  user_delete: 'Dar de baja una cuenta',
  revoke_tokens: 'Cerrar sesiones',
  link_generate: 'Generar un link de acceso',
  send: 'Enviar',
  put: 'Subir un archivo',
  get: 'Bajar un archivo',
  delete: 'Borrar un archivo',
  sign: 'Firmar un enlace',
  probe: 'Sondeo',
  table: 'Calcular distancias',
  route: 'Trazar un recorrido',
  read: 'Leer un documento',
  assistant_query: 'Consulta al asistente',
};

export const operationLabel = (operation: string): string => OPERATION_LABEL[operation] ?? operation;

/** El rango del detalle: 24 horas por omisión. */
export const INTEGRATION_RANGES = [
  { value: '24h', label: 'Últimas 24 horas', hours: 24 },
  { value: '7d', label: 'Últimos 7 días', hours: 24 * 7 },
  { value: '30d', label: 'Últimos 30 días', hours: 24 * 30 },
] as const;

export type IntegrationRange = (typeof INTEGRATION_RANGES)[number]['value'];

export const isIntegrationRange = (value: string): value is IntegrationRange =>
  INTEGRATION_RANGES.some((range) => range.value === value);

const HOUR_MS = 3_600_000;

/**
 * El inicio del rango, redondeado a la hora para que la consulta no cambie en cada dibujo; sin `to` el back llega
 * hasta ahora.
 */
export const rangeStart = (range: IntegrationRange, now: number): string => {
  const hours = INTEGRATION_RANGES.find((r) => r.value === range)?.hours ?? 24;
  return new Date(Math.floor(now / HOUR_MS) * HOUR_MS - hours * HOUR_MS).toISOString();
};

/** Cuántas están caídas o con problemas, y el tono del contador: peligro si alguna está caída. */
export const attentionOf = (items: IntegrationSummary[]): { count: number; tone: Tone } => {
  const down = items.filter((item) => item.state === 'down').length;
  const degraded = items.filter((item) => item.state === 'degraded').length;
  return { count: down + degraded, tone: down > 0 ? 'danger' : 'warn' };
};

/** Las caídas primero, después las que tienen problemas; el resto en el orden de la API. */
export const sortIntegrations = (items: IntegrationSummary[]): IntegrationSummary[] => {
  const rank = (item: IntegrationSummary) => (item.state === 'down' ? 0 : item.state === 'degraded' ? 1 : 2);
  return [...items].sort((a, b) => rank(a) - rank(b));
};

/** «23 %», «0,5 %». */
export const formatErrorRate = (rate: number): string => {
  const percent = rate * 100;
  return `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: percent < 10 ? 1 : 0 }).format(percent)} %`;
};

/** «420 ms», «2,4 s»; `—` sin dato. */
export const formatMs = (ms: number | null | undefined): string => {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(ms / 1000)} s`;
};

/** «hace 5m», «hace 3h», «hace 2 días». */
export const formatAgo = (iso: string, now: number): string => {
  const hours = (now - new Date(iso).getTime()) / HOUR_MS;
  if (hours < 48) return formatElapsed(iso, now);
  return `hace ${Math.floor(hours / 24)} días`;
};

export interface BucketPoint {
  bucket: string;
  calls: number;
  failures: number;
}

/** Llamadas y fallas (errores y plazos vencidos) por balde, sumando las operaciones. */
export const bucketTotals = (series: IntegrationSeriesPoint[]): BucketPoint[] => {
  const byBucket = new Map<string, BucketPoint>();
  for (const point of series) {
    const current = byBucket.get(point.bucket) ?? { bucket: point.bucket, calls: 0, failures: 0 };
    current.calls += point.calls;
    current.failures += point.errors + point.timeouts;
    byBucket.set(point.bucket, current);
  }
  return [...byBucket.values()].sort((a, b) => a.bucket.localeCompare(b.bucket));
};

export interface OperationRow {
  operation: string;
  calls: number;
  errors: number;
  timeouts: number;
  fallbacks: number;
  rejected: number;
  avgMs: number | null;
}

/** Los totales por operación; la demora media se pondera por llamadas. */
export const operationRows = (series: IntegrationSeriesPoint[]): OperationRow[] => {
  const rows = new Map<string, OperationRow & { weighted: number; weight: number }>();
  for (const point of series) {
    const row = rows.get(point.operation) ?? {
      operation: point.operation,
      calls: 0,
      errors: 0,
      timeouts: 0,
      fallbacks: 0,
      rejected: 0,
      avgMs: null,
      weighted: 0,
      weight: 0,
    };
    row.calls += point.calls;
    row.errors += point.errors;
    row.timeouts += point.timeouts;
    row.fallbacks += point.fallbacks;
    row.rejected += point.rejected;
    if (point.avgMs !== null) {
      row.weighted += point.avgMs * point.calls;
      row.weight += point.calls;
    }
    rows.set(point.operation, row);
  }
  return [...rows.values()]
    .map(({ weighted, weight, ...row }) => ({ ...row, avgMs: weight > 0 ? weighted / weight : null }))
    .sort((a, b) => b.calls - a.calls);
};
