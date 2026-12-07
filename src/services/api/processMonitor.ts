import { env } from '../../config/env';
import { http } from './httpClient';
import type {
  PauseProcessBody,
  ProcessCompanies,
  ProcessCompanyRow,
  ProcessControl,
  ProcessDetail,
  ProcessRunDetail,
  RunAccepted,
  RunCompanies,
  RunProcessBody,
  Trace,
} from './types';

/**
 * El monitor de procesos de la plataforma. Lo nuevo vive en la v3 de la API (`/v3/platform/processes/:process…` y
 * `/v3/process-runs/:runId/companies`), el detalle de una corrida y las trazas: todo por la v3. Todo es del administrador general: a cualquier otro rol la API le responde 403.
 */

const V3 = { baseURL: env.apiUrlV3 };

/** La clave de un proceso automático del catálogo del back (`repurchase_anticipate`, `fleet_alerts`…). */
export type ProcessKey = ProcessDetail['process'];

const path = (process: ProcessKey) => `/platform/processes/${encodeURIComponent(process)}`;

/** GET /v3/platform/processes/:process: la ficha (catálogo, salud, pausa, SLO, serie de 30 días, últimas corridas). */
export const getProcessDetail = async (process: ProcessKey): Promise<ProcessDetail> => {
  const { data } = await http.get<ProcessDetail>(path(process), V3);
  return data;
};

export interface ProcessCompaniesParams {
  status?: ProcessCompanyRow['state'];
  limit: number;
  offset: number;
}

/** GET /v3/platform/processes/:process/companies: el proceso en cada empresa, primero las que fallan. */
export const getProcessCompanies = async (
  process: ProcessKey,
  { status, limit, offset }: ProcessCompaniesParams,
): Promise<ProcessCompanies> => {
  const { data } = await http.get<ProcessCompanies>(`${path(process)}/companies`, {
    ...V3,
    params: { status: status || undefined, limit, offset },
  });
  return data;
};

/** POST /v3/platform/processes/:process/run: corre el proceso ahora o, con `distributorId`, reintenta esa empresa. */
export const runProcess = async (process: ProcessKey, body: RunProcessBody): Promise<RunAccepted> => {
  const { data } = await http.post<RunAccepted>(`${path(process)}/run`, body, V3);
  return data;
};

/** PUT /v3/platform/processes/:process/pause: pausa el proceso entero o, con `distributorId`, una empresa. */
export const pauseProcess = async (process: ProcessKey, body: PauseProcessBody): Promise<ProcessControl> => {
  const { data } = await http.put<ProcessControl>(`${path(process)}/pause`, body, V3);
  return data;
};

/** DELETE /v3/platform/processes/:process/pause: reanuda el proceso entero o, con `distributorId`, esa empresa. */
export const resumeProcess = async (process: ProcessKey, distributorId?: string): Promise<void> => {
  await http.delete(`${path(process)}/pause`, { ...V3, params: { distributorId: distributorId || undefined } });
};

/** POST /v3/platform/processes/:process/companies/:distributorId/circuit/reset: cierra el cortacircuito de la empresa. */
export const resetProcessCircuit = async (process: ProcessKey, distributorId: string): Promise<void> => {
  await http.post(`${path(process)}/companies/${distributorId}/circuit/reset`, undefined, V3);
};

/** GET /v3/process-runs/:runId: el detalle de una corrida (tiempos, disparo, contadores, error, traza). */
export const getProcessRun = async (runId: string): Promise<ProcessRunDetail> => {
  const { data } = await http.get<ProcessRunDetail>(`/process-runs/${runId}`, V3);
  return data;
};

/** GET /v3/process-runs/:runId/companies: qué pasó con cada empresa que la corrida recorrió. */
export const getProcessRunCompanies = async (runId: string): Promise<RunCompanies> => {
  const { data } = await http.get<RunCompanies>(`/process-runs/${runId}/companies`, V3);
  return data;
};

/** GET /v3/platform/traces/:traceId: la línea de tiempo de un pedido o de una corrida. */
export const getTrace = async (traceId: string): Promise<Trace> => {
  const { data } = await http.get<Trace>(`/platform/traces/${encodeURIComponent(traceId)}`, V3);
  return data;
};
