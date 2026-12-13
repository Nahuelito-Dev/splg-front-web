import { env } from '../../config/env';
import { http } from './httpClient';
import type {
  CompanyIntegrations,
  IntegrationDetail,
  IntegrationEvents,
  IntegrationProbeResult,
  IntegrationSummary,
  Integrations,
} from './types';

/**
 * La salud de los servicios externos (`/v3/platform/system/integrations`): sólo el administrador general. Los textos de
 * error ya vienen saneados desde el back (sin claves ni datos personales).
 */

export type IntegrationKey = IntegrationSummary['integration'];

export interface IntegrationRangeParams {
  /** Instantes ISO. */
  from?: string;
  to?: string;
  distributorId?: string;
}

export interface IntegrationEventsParams extends IntegrationRangeParams {
  outcome?: string;
  /** `false`: sólo los eventos que no se pudieron vincular a una empresa. */
  linked?: boolean;
  limit: number;
  offset: number;
}

const base = { baseURL: env.apiUrlV3 };

/** GET /v3/platform/system/integrations: una fila por servicio, con el estado de los últimos 15 minutos. */
export const getIntegrations = async (): Promise<Integrations> => {
  const { data } = await http.get<Integrations>('/platform/system/integrations', base);
  return data;
};

/** GET /v3/platform/system/integrations/:integration: serie por hora o día, por operación y, si aplica, por empresa. */
export const getIntegrationDetail = async (
  integration: string,
  { from, to, distributorId }: IntegrationRangeParams,
): Promise<IntegrationDetail> => {
  const { data } = await http.get<IntegrationDetail>(`/platform/system/integrations/${integration}`, {
    ...base,
    params: { from: from || undefined, to: to || undefined, distributorId: distributorId || undefined },
  });
  return data;
};

/** GET /v3/platform/system/integrations/:integration/events: la bitácora de eventos, de lo más nuevo a lo más viejo. */
export const listIntegrationEvents = async (
  integration: string,
  { from, to, distributorId, outcome, linked, limit, offset }: IntegrationEventsParams,
): Promise<IntegrationEvents> => {
  const { data } = await http.get<IntegrationEvents>(`/platform/system/integrations/${integration}/events`, {
    ...base,
    params: {
      from: from || undefined,
      to: to || undefined,
      distributorId: distributorId || undefined,
      outcome: outcome || undefined,
      linked,
      limit,
      offset,
    },
  });
  return data;
};

/**
 * POST /v3/platform/system/integrations/:integration/probe: sondea el servicio ahora. 400 `INTEGRATION_NOT_PROBEABLE` si
 * no tiene sondeo y 429 `INTEGRATION_PROBE_COOLDOWN` (uno por minuto).
 */
export const probeIntegration = async (integration: string): Promise<IntegrationProbeResult> => {
  const { data } = await http.post<IntegrationProbeResult>(
    `/platform/system/integrations/${integration}/probe`,
    undefined,
    base,
  );
  return data;
};

/** GET /v3/platform/companies/:id/integrations: la cuenta de Mercado Pago de la empresa y lo que usó de cada servicio. */
export const getCompanyIntegrations = async (companyId: string): Promise<CompanyIntegrations> => {
  const { data } = await http.get<CompanyIntegrations>(`/platform/companies/${companyId}/integrations`, base);
  return data;
};
