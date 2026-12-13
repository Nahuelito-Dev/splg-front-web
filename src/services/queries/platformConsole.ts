import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import {
  blockCompanyAdmin,
  changeCompanyStatus,
  createCompanyAdmin,
  getCompanyStatusHistory,
  getDocumentReadingUsage,
  getPlatformCompany,
  getPlatformOverview,
  getPlatformProcesses,
  listPlatformActivity,
  listPlatformCompanies,
  sendCompanyAdminAccessLink,
  setCompanyOwnedByPlatform,
  type PlatformActivityParams,
  type PlatformCompaniesParams,
  type PlatformRangeParams,
} from '../api/platformConsole';
import type { ChangeCompanyStatusBody, CreateCompanyAdminBody } from '../api/types';
import { queryKeys } from './queryKeys';

const keys = queryKeys.platformConsole;
/** Procesos y alertas: tablero de vigilancia, se refresca solo. */
const REFRESH_MS = 30_000;

export const usePlatformOverview = (params: PlatformRangeParams) =>
  useQuery({
    queryKey: [...keys.all, 'overview', params] as const,
    queryFn: () => getPlatformOverview(params),
    placeholderData: keepPreviousData,
  });

export const usePlatformCompanies = (params: PlatformCompaniesParams, { enabled = true } = {}) =>
  useQuery({
    queryKey: keys.list({ kind: 'companies', ...params }),
    queryFn: () => listPlatformCompanies(params),
    placeholderData: keepPreviousData,
    enabled,
  });

/** El tope de página de `GET /v3/platform/companies`. */
const COMPANIES_PAGE = 100;

/**
 * Todas las empresas vigentes, para elegir una: se piden de a páginas de 100 hasta llegar al total que informa la API
 * (sin tope silencioso). `loading` sigue en `true` mientras falten páginas.
 */
export const useAllPlatformCompanies = () => {
  const query = useInfiniteQuery({
    queryKey: keys.list({ kind: 'companies-all' }),
    queryFn: ({ pageParam }) => listPlatformCompanies({ limit: COMPANIES_PAGE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0);
      return loaded < last.total && last.items.length > 0 ? loaded : undefined;
    },
  });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  // Las páginas cargadas van en las dependencias: si la siguiente llega en el mismo render, igual se pide la otra.
  const pagesLoaded = query.data?.pages.length ?? 0;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, pagesLoaded]);
  const companies = query.data?.pages.flatMap((page) => page.items) ?? [];
  return {
    companies,
    total: query.data?.pages[0]?.total,
    loading: query.isPending || Boolean(hasNextPage),
    error: query.error,
  };
};

export const usePlatformCompany = (id: string | undefined, params: PlatformRangeParams = {}) =>
  useQuery({
    queryKey: [...keys.detail(id ?? ''), params] as const,
    queryFn: () => getPlatformCompany(id ?? '', params),
    enabled: Boolean(id),
    placeholderData: keepPreviousData,
  });

export const useSetCompanyOwnedByPlatform = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ownedByPlatform }: { id: string; ownedByPlatform: boolean }) =>
      setCompanyOwnedByPlatform(id, ownedByPlatform),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  });
};

export const usePlatformProcesses = () =>
  useQuery({
    queryKey: [...keys.all, 'processes'] as const,
    queryFn: getPlatformProcesses,
    refetchInterval: REFRESH_MS,
  });

export const useDocumentReadingUsage = (month: string) =>
  useQuery({
    queryKey: [...keys.all, 'document-reading-usage', month] as const,
    queryFn: () => getDocumentReadingUsage(month),
    placeholderData: keepPreviousData,
  });

export const usePlatformActivity = (params: PlatformActivityParams) =>
  useQuery({
    queryKey: keys.list({ kind: 'activity', ...params }),
    queryFn: () => listPlatformActivity(params),
    placeholderData: keepPreviousData,
  });

/** El tamaño de página de la línea de tiempo de estados de la ficha. */
export const STATUS_HISTORY_PAGE = 10;

/** La línea de tiempo de estados de una empresa, de a páginas: `fetchNextPage` trae los cambios más viejos. */
export const useCompanyStatusHistory = (companyId: string | undefined) =>
  useInfiniteQuery({
    queryKey: [...keys.all, 'status-history', companyId ?? ''] as const,
    queryFn: ({ pageParam }) =>
      getCompanyStatusHistory(companyId ?? '', { limit: STATUS_HISTORY_PAGE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last) => {
      const next = last.offset + last.items.length;
      return next < last.total && last.items.length > 0 ? next : undefined;
    },
    enabled: Boolean(companyId),
  });

/** Suspender, reactivar o pasar a prueba: refresca listados, fichas y la línea de tiempo (todo cuelga de `platformConsole`). */
export const useChangeCompanyStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: ChangeCompanyStatusBody & { id: string }) => changeCompanyStatus(id, body),
    // También en el error: un 409 por estado desactualizado se arregla mostrando el estado de ahora.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.distributors.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navCounters.all }),
      ]),
  });
};

/** Lo que se hace sobre los administradores de una empresa desde su ficha; también en el error se relee la ficha. */
const useCompanyAdminMutation = <V>(mutationFn: (variables: V) => Promise<unknown>) => {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn, onSettled: () => queryClient.invalidateQueries({ queryKey: keys.all }) });
};

export const useCreateCompanyAdmin = (companyId: string) =>
  useCompanyAdminMutation((body: CreateCompanyAdminBody) => createCompanyAdmin(companyId, body));

export const useSendCompanyAdminAccessLink = (companyId: string) =>
  useCompanyAdminMutation(({ userId, reason }: { userId: string; reason: string }) =>
    sendCompanyAdminAccessLink(companyId, userId, reason),
  );

export const useBlockCompanyAdmin = (companyId: string) =>
  useCompanyAdminMutation(({ userId, ...body }: { userId: string; blocked: boolean; reason: string }) =>
    blockCompanyAdmin(companyId, userId, body),
  );
