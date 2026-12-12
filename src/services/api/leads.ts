import { env } from '../../config/env';
import { http } from './httpClient';

import type {
  ChangeLeadStatusBody,
  CreateLeadBody,
  LeadAssignee,
  LeadDetail,
  LeadEvent,
  LeadEventList,
  LeadList,
  LeadOnboardingDraft,
  LeadPerson,
  LeadSummary,
} from './types';

export type {
  ChangeLeadStatusBody,
  CreateLeadBody,
  LeadAssignee,
  LeadDetail,
  LeadEvent,
  LeadList,
  LeadPerson,
  LeadSummary,
};
export type LeadEvents = LeadEventList;
export type LeadDraft = LeadOnboardingDraft;
export type LeadSource = LeadSummary['source'];
export type LeadStatus = LeadSummary['status'];
export type LeadDiscardReason = NonNullable<LeadSummary['discardReason']>;
export type LeadEventType = LeadEvent['type'];
export type LeadCounts = LeadList['counts'];

/** Filtros del listado (query string de `GET /v3/platform/leads`). */
export interface LeadFilters {
  status?: LeadStatus[];
  source?: LeadSource[];
  assignedTo?: string;
  q?: string;
  from?: string;
  to?: string;
  limit: number;
  offset: number;
}

const V3 = { baseURL: env.apiUrlV3 };
const path = (id: string) => `/platform/leads/${id}`;
/** La API recibe las listas separadas por coma; axios las mandaría como `status[]` y respondería 400. */
const withLists = ({ status, source, ...filters }: Partial<LeadFilters>) => ({
  ...filters,
  status: status?.length ? status.join(',') : undefined,
  source: source?.length ? source.join(',') : undefined,
});
export const listLeads = async (params: LeadFilters): Promise<LeadList> =>
  (await http.get<LeadList>('/platform/leads', { ...V3, params: withLists(params) })).data;
export const listLeadAssignees = async (): Promise<LeadAssignee[]> =>
  (await http.get<LeadAssignee[]>('/platform/leads/assignees', V3)).data;
export const getLead = async (id: string): Promise<LeadDetail> => (await http.get<LeadDetail>(path(id), V3)).data;
export const listLeadEvents = async (id: string, params: { limit: number; offset: number }): Promise<LeadEvents> =>
  (await http.get<LeadEvents>(`${path(id)}/events`, { ...V3, params })).data;
export const getLeadOnboardingDraft = async (id: string): Promise<LeadDraft> =>
  (await http.get<LeadDraft>(`${path(id)}/onboarding-draft`, V3)).data;
export const createLead = async (body: CreateLeadBody): Promise<LeadDetail> =>
  (await http.post<LeadDetail>('/platform/leads', body, V3)).data;
export const updateLead = async (id: string, body: Partial<CreateLeadBody>): Promise<LeadDetail> =>
  (await http.patch<LeadDetail>(path(id), body, V3)).data;
export const changeLeadStatus = async (id: string, body: ChangeLeadStatusBody): Promise<LeadDetail> =>
  (await http.post<LeadDetail>(`${path(id)}/status`, body, V3)).data;
export const addLeadNote = async (id: string, note: string): Promise<LeadEvent> =>
  (await http.post<LeadEvent>(`${path(id)}/notes`, { note }, V3)).data;
export const deleteLead = async (id: string): Promise<void> => {
  await http.delete(path(id), V3);
};
/** Exporta todas las filas que coinciden con los filtros, no sólo la página visible. */
export const exportLeads = async (
  filters: Omit<LeadFilters, 'limit' | 'offset'>,
  format: 'csv' | 'xlsx',
): Promise<Blob> =>
  (
    await http.get<Blob>('/platform/leads/export', {
      ...V3,
      params: { ...withLists(filters), format },
      responseType: 'blob',
    })
  ).data;
export const leadExportUrl = (filters: Omit<LeadFilters, 'limit' | 'offset'>, format: 'csv' | 'xlsx') => {
  const params = new URLSearchParams({ format });
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else if (value) params.set(key, value);
  }
  return `${env.apiUrlV3}/platform/leads/export?${params.toString()}`;
};
