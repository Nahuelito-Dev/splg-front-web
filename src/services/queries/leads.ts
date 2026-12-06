import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addLeadNote,
  changeLeadStatus,
  createLead,
  deleteLead,
  exportLeads,
  getLead,
  getLeadOnboardingDraft,
  listLeadAssignees,
  listLeadEvents,
  listLeads,
  updateLead,
  type ChangeLeadStatusBody,
  type CreateLeadBody,
  type LeadFilters,
} from '../api/leads';
import { queryKeys } from './queryKeys';

const keys = queryKeys.platformLeads;
export const useLeads = (filters: LeadFilters, { enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: keys.list(filters),
    queryFn: () => listLeads(filters),
    placeholderData: keepPreviousData,
    enabled,
  });
export const useLeadAssignees = () =>
  useQuery({ queryKey: [...keys.all, 'assignees'] as const, queryFn: listLeadAssignees });
export const useLead = (id: string | null) =>
  useQuery({ queryKey: keys.detail(id ?? 'none'), queryFn: () => getLead(id as string), enabled: Boolean(id) });
export const useLeadEvents = (id: string | null) =>
  useQuery({
    queryKey: [...keys.detail(id ?? 'none'), 'events'] as const,
    queryFn: () => listLeadEvents(id as string, { limit: 100, offset: 0 }),
    enabled: Boolean(id),
  });
export const useLeadDraft = (id: string | null) =>
  useQuery({
    queryKey: [...keys.detail(id ?? 'none'), 'onboarding-draft'] as const,
    queryFn: () => getLeadOnboardingDraft(id as string),
    enabled: Boolean(id),
  });
const useLeadMutation = <T>(fn: (value: T) => Promise<unknown>) => {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => void client.invalidateQueries({ queryKey: keys.all }) });
};
export const useCreateLead = () => useLeadMutation((body: CreateLeadBody) => createLead(body));
export const useUpdateLead = () =>
  useLeadMutation(({ id, body }: { id: string; body: Partial<CreateLeadBody> }) => updateLead(id, body));
export const useChangeLeadStatus = () =>
  useLeadMutation(({ id, body }: { id: string; body: ChangeLeadStatusBody }) => changeLeadStatus(id, body));
export const useAddLeadNote = () =>
  useLeadMutation(({ id, note }: { id: string; note: string }) => addLeadNote(id, note));
export const useDeleteLead = () => useLeadMutation((id: string) => deleteLead(id));
export const useExportLeads = () =>
  useMutation({
    mutationFn: ({ filters, format }: { filters: Omit<LeadFilters, 'limit' | 'offset'>; format: 'csv' | 'xlsx' }) =>
      exportLeads(filters, format),
  });
