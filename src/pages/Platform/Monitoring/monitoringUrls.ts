import type { ProcessKey } from '../../../services/api/processMonitor';

export const MONITORING_PATH = '/platform/monitoring';

/** La ficha de un proceso. */
export const processUrl = (process: ProcessKey): string => `${MONITORING_PATH}/processes/${process}`;

/** La ficha de un servicio externo. */
export const integrationUrl = (integration: string): string =>
  `${MONITORING_PATH}/integrations/${encodeURIComponent(integration)}`;

/** El buscador de trazas con una ya cargada. */
export const traceUrl = (traceId: string): string =>
  `${MONITORING_PATH}?tab=trace&trace=${encodeURIComponent(traceId)}`;
