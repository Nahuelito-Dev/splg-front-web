import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getCompanyIntegrations,
  getIntegrationDetail,
  getIntegrations,
  listIntegrationEvents,
  probeIntegration,
  type IntegrationEventsParams,
  type IntegrationRangeParams,
} from '../api/platformIntegrations';
import { queryKeys } from './queryKeys';

const keys = queryKeys.platformIntegrations;
/** Tablero de vigilancia: se refresca solo, como los procesos. */
const REFRESH_MS = 30_000;

export const useIntegrations = () =>
  useQuery({
    queryKey: keys.list({ kind: 'summary' }),
    queryFn: getIntegrations,
    refetchInterval: REFRESH_MS,
  });

export const useIntegrationDetail = (integration: string | undefined, params: IntegrationRangeParams) =>
  useQuery({
    queryKey: [...keys.detail(integration ?? ''), 'series', params] as const,
    queryFn: () => getIntegrationDetail(integration ?? '', params),
    enabled: Boolean(integration),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  });

export const useIntegrationEvents = (integration: string | undefined, params: IntegrationEventsParams) =>
  useQuery({
    queryKey: [...keys.detail(integration ?? ''), 'events', params] as const,
    queryFn: () => listIntegrationEvents(integration ?? '', params),
    enabled: Boolean(integration),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  });

/** Sondear ahora: refresca el listado, el detalle y los eventos (todo cuelga de `platformIntegrations`). */
export const useProbeIntegration = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (integration: string) => probeIntegration(integration),
    // También en el error: un 429 o un sondeo fallido dejan datos nuevos (o ninguno) que conviene releer.
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  });
};

export const useCompanyIntegrations = (companyId: string | undefined) =>
  useQuery({
    queryKey: [...keys.all, 'company', companyId ?? ''] as const,
    queryFn: () => getCompanyIntegrations(companyId ?? ''),
    enabled: Boolean(companyId),
    refetchInterval: REFRESH_MS,
  });
