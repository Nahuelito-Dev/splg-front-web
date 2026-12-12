import { useQuery } from '@tanstack/react-query';
import { toApiError } from '../api/errors';
import { getCompanyNavCounters, getPlatformNavCounters } from '../api/navCounters';
import { queryKeys } from './queryKeys';

export const NAV_COUNTERS_POLL_MS = 60_000;

const keys = queryKeys.navCounters;

/**
 * Sin reintentos: se vuelve a pedir en el próximo ciclo. Tras un 403 (sin el permiso o fuera de su lado) se deja de
 * preguntar.
 */
const POLLING = {
  retry: false,
  refetchInterval: (query: { state: { error: unknown } }) =>
    query.state.error && toApiError(query.state.error).status === 403 ? false : NAV_COUNTERS_POLL_MS,
} as const;

export const usePlatformNavCounters = (enabled: boolean) =>
  useQuery({ queryKey: [...keys.all, 'platform'] as const, queryFn: getPlatformNavCounters, enabled, ...POLLING });

export const useCompanyNavCounters = (enabled: boolean) =>
  useQuery({ queryKey: [...keys.all, 'company'] as const, queryFn: getCompanyNavCounters, enabled, ...POLLING });
