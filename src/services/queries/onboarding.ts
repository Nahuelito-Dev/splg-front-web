import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createOnboarding,
  createPlatformTemplate,
  deletePlatformTemplate,
  getOnboardingOptions,
  getPlatformTemplatePreview,
  listOfferedTemplates,
  listOnboardingHistory,
  listPlatformTemplates,
  updatePlatformTemplate,
  validateOnboarding,
  type PageParams,
  type TemplatesParams,
} from '../api/onboarding';
import type { CreateOnboardingBody, CreatePlatformTemplateBody, UpdatePlatformTemplateBody } from '../api/types';
import { queryKeys } from './queryKeys';

const onboardingKeys = queryKeys.platformOnboarding;
const templateKeys = queryKeys.platformTemplates;

/** Planes y módulos cambian muy poco: no se vuelven a pedir en cada paso del asistente. */
const OPTIONS_STALE_MS = 5 * 60_000;

export const useOnboardingOptions = () =>
  useQuery({ queryKey: onboardingKeys.detail('options'), queryFn: getOnboardingOptions, staleTime: OPTIONS_STALE_MS });

export const useOnboardingHistory = (params: PageParams) =>
  useQuery({
    queryKey: onboardingKeys.list(params),
    queryFn: () => listOnboardingHistory(params),
    placeholderData: keepPreviousData,
  });

/** La validación de un paso: es una lectura, pero se dispara al tocar «Siguiente». */
export const useValidateOnboarding = () => useMutation({ mutationFn: validateOnboarding });

interface CreateVariables {
  body: CreateOnboardingBody;
  idempotencyKey: string;
  leadId?: string | null;
}

export const useCreateOnboarding = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ body, idempotencyKey, leadId }: CreateVariables) => createOnboarding(body, idempotencyKey, leadId),
    // El asistente reintenta él mismo con la misma clave: un reintento automático taparía el error.
    retry: false,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: onboardingKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.platformConsole.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.distributors.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.navCounters.all });
    },
  });
};

export const usePlatformTemplates = (params: TemplatesParams, { enabled = true } = {}) =>
  useQuery({
    queryKey: templateKeys.list(params),
    queryFn: () => listPlatformTemplates(params),
    placeholderData: keepPreviousData,
    enabled,
  });

/** Las plantillas que se pueden elegir en el alta, todas (por tipo y sin tope de página). */
export const useOfferedTemplates = () =>
  useQuery({ queryKey: templateKeys.list({ offered: true }), queryFn: listOfferedTemplates });

export const usePlatformTemplatePreview = (id: string | null | undefined) =>
  useQuery({
    queryKey: [...templateKeys.detail(id ?? 'none'), 'preview'] as const,
    queryFn: () => getPlatformTemplatePreview(id as string),
    enabled: Boolean(id),
  });

const useTemplateMutation = <V>(mutationFn: (variables: V) => Promise<unknown>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: templateKeys.all }),
  });
};

export const useCreatePlatformTemplate = () =>
  useTemplateMutation((body: CreatePlatformTemplateBody) => createPlatformTemplate(body));

export const useUpdatePlatformTemplate = () =>
  useTemplateMutation(({ id, body }: { id: string; body: UpdatePlatformTemplateBody }) =>
    updatePlatformTemplate(id, body),
  );

export const useDeletePlatformTemplate = () => useTemplateMutation((id: string) => deletePlatformTemplate(id));
