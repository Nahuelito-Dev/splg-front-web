import { env } from '../../config/env';
import { http } from './httpClient';
import type {
  ActivityList,
  BlockCompanyAdminBody,
  ChangeCompanyStatusBody,
  CompanyAdminCreated,
  CompanyDetailV3,
  CompanyList,
  CompanyListItem,
  CompanyStatusChange,
  CompanyStatusHistory,
  CreateCompanyAdminBody,
  DocumentReadingUsage,
  PlatformCompany,
  PlatformOverview,
  PlatformProcessesV3,
} from './types';

/**
 * El panel de plataforma (`/v3/platform/*`): lo que el administrador general ve sin entrar a una empresa. Todo es
 * `@Auth(SUPER_ADMIN)`: a cualquier otro rol la API le responde 403. Montos y totales los calcula el back.
 */

/** Período en días argentinos (`AAAA-MM-DD`, inclusivos). Sin extremos, el mes en curso hasta hoy. */
export interface PlatformRangeParams {
  from?: string;
  to?: string;
}

const range = ({ from, to }: PlatformRangeParams) => ({ from: from || undefined, to: to || undefined });

/** GET /v3/platform/overview: empresas por estado, totales del período, lector del mes, procesos y soporte. */
export const getPlatformOverview = async (params: PlatformRangeParams = {}): Promise<PlatformOverview> => {
  const { data } = await http.get<PlatformOverview>('/platform/overview', {
    baseURL: env.apiUrlV3,
    params: range(params),
  });
  return data;
};

export interface PlatformCompaniesParams extends PlatformRangeParams {
  status?: CompanyListItem['status'];
  ownedByPlatform?: boolean;
  limit: number;
  offset: number;
}

/** GET /v3/platform/companies: las empresas vigentes, primero las propias de la plataforma y después por nombre. */
export const listPlatformCompanies = async ({
  status,
  ownedByPlatform,
  limit,
  offset,
  ...period
}: PlatformCompaniesParams): Promise<CompanyList> => {
  const { data } = await http.get<CompanyList>('/platform/companies', {
    baseURL: env.apiUrlV3,
    params: { ...range(period), status: status || undefined, ownedByPlatform, limit, offset },
  });
  return data;
};

/** GET /v3/platform/companies/:id: la ficha (empresa, métricas del período, lector, procesos, admins y soporte). */
export const getPlatformCompany = async (id: string, params: PlatformRangeParams = {}): Promise<CompanyDetailV3> => {
  const { data } = await http.get<CompanyDetailV3>(`/platform/companies/${id}`, {
    baseURL: env.apiUrlV3,
    params: range(params),
  });
  return data;
};

/**
 * PUT /v3/platform/companies/:id/owned-by-platform: marca o desmarca la empresa propia. Marcar una empresa que no es
 * de prueba de la plataforma da 409 `COMPANY_NOT_PLATFORM_OWNED`; desmarcar siempre se puede.
 */
export const setCompanyOwnedByPlatform = async (id: string, ownedByPlatform: boolean): Promise<PlatformCompany> => {
  const { data } = await http.put<PlatformCompany>(
    `/platform/companies/${id}/owned-by-platform`,
    { ownedByPlatform },
    { baseURL: env.apiUrlV3 },
  );
  return data;
};

/**
 * GET /v3/platform/processes: por proceso, la salud de las empresas que lo corren, alertas y fallas de 24 h, más lo
 * del monitor (pausas, cortacircuitos, objetivo de servicio y tendencia de la semana).
 */
export const getPlatformProcesses = async (): Promise<PlatformProcessesV3> => {
  const { data } = await http.get<PlatformProcessesV3>('/platform/processes', { baseURL: env.apiUrlV3 });
  return data;
};

/** GET /v3/platform/document-reading-usage: lecturas y costo del lector por empresa en el mes (`AAAA-MM`). */
export const getDocumentReadingUsage = async (month?: string): Promise<DocumentReadingUsage> => {
  const { data } = await http.get<DocumentReadingUsage>('/platform/document-reading-usage', {
    baseURL: env.apiUrlV3,
    params: { month: month || undefined },
  });
  return data;
};

export interface PlatformActivityParams {
  /** Días argentinos (`AAAA-MM-DD`); el back recibe instantes. */
  from?: string;
  to?: string;
  actorUserId?: string;
  distributorId?: string;
  limit: number;
  offset: number;
}

/** Los días del filtro son argentinos: `to` incluye el día entero. */
export const platformActivityQuery = ({
  from,
  to,
  actorUserId,
  distributorId,
  limit,
  offset,
}: PlatformActivityParams) => ({
  from: from ? `${from}T00:00:00-03:00` : undefined,
  to: to ? `${to}T23:59:59.999-03:00` : undefined,
  actorUserId: actorUserId || undefined,
  distributorId: distributorId || undefined,
  limit,
  offset,
});

/** GET /v3/platform/activity: la auditoría propia de la plataforma, de lo más nuevo a lo más viejo. */
export const listPlatformActivity = async (params: PlatformActivityParams): Promise<ActivityList> => {
  const { data } = await http.get<ActivityList>('/platform/activity', {
    baseURL: env.apiUrlV3,
    params: platformActivityQuery(params),
  });
  return data;
};

/**
 * POST /v3/platform/companies/:id/status: suspende, reactiva o pasa a prueba una empresa, con motivo (5 a 500). Responde el
 * estado y la fila del historial que dejó el cambio. 409 por código: `COMPANY_STATUS_UNCHANGED`,
 * `COMPANY_STATUS_TRANSITION_INVALID`, `COMPANY_STATUS_NOT_MANAGEABLE` y `PLATFORM_COMPANY_CANNOT_BE_SUSPENDED`.
 */
export const changeCompanyStatus = async (id: string, body: ChangeCompanyStatusBody): Promise<CompanyStatusChange> => {
  const { data } = await http.post<CompanyStatusChange>(`/platform/companies/${id}/status`, body, {
    baseURL: env.apiUrlV3,
  });
  return data;
};

export interface CompanyStatusHistoryParams {
  limit: number;
  offset: number;
}

/** GET /v3/platform/companies/:id/status-history: la línea de tiempo de estados, del cambio más nuevo al más viejo. */
export const getCompanyStatusHistory = async (
  id: string,
  { limit, offset }: CompanyStatusHistoryParams,
): Promise<CompanyStatusHistory> => {
  const { data } = await http.get<CompanyStatusHistory>(`/platform/companies/${id}/status-history`, {
    baseURL: env.apiUrlV3,
    params: { limit, offset },
  });
  return data;
};

/**
 * POST /v3/platform/companies/:id/admins: da de alta a un administrador sin contraseña; le llega un correo con el enlace
 * para crearla. 409 si el correo o el teléfono ya tienen cuenta, o `PLAN_LIMIT_REACHED`.
 */
export const createCompanyAdmin = async (
  companyId: string,
  body: CreateCompanyAdminBody,
): Promise<CompanyAdminCreated> => {
  const { data } = await http.post<CompanyAdminCreated>(`/platform/companies/${companyId}/admins`, body, {
    baseURL: env.apiUrlV3,
  });
  return data;
};

/** POST /v3/platform/companies/:id/admins/:userId/access-link: otro correo con el enlace de acceso (uno cada 5 minutos). */
export const sendCompanyAdminAccessLink = async (companyId: string, userId: string, reason: string): Promise<void> => {
  await http.post(
    `/platform/companies/${companyId}/admins/${userId}/access-link`,
    { reason },
    { baseURL: env.apiUrlV3 },
  );
};

/** PATCH /v3/platform/companies/:id/admins/:userId/block: bloquea o desbloquea; 409 si es el último que puede entrar. */
export const blockCompanyAdmin = async (
  companyId: string,
  userId: string,
  body: BlockCompanyAdminBody,
): Promise<void> => {
  await http.patch(`/platform/companies/${companyId}/admins/${userId}/block`, body, { baseURL: env.apiUrlV3 });
};
