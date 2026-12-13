import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getProcessCompanies,
  getProcessDetail,
  getProcessRun,
  getProcessRunCompanies,
  getTrace,
  pauseProcess,
  resetProcessCircuit,
  resumeProcess,
  runProcess,
  type ProcessCompaniesParams,
  type ProcessKey,
} from '../api/processMonitor';
import type { PauseProcessBody, RunProcessBody } from '../api/types';
import { queryKeys } from './queryKeys';

const keys = queryKeys.processMonitor;
/** Tablero de vigilancia: se refresca solo. */
const REFRESH_MS = 30_000;

export const useProcessDetail = (process: ProcessKey | undefined) =>
  useQuery({
    queryKey: keys.detail(process ?? ''),
    queryFn: () => getProcessDetail(process as ProcessKey),
    enabled: Boolean(process),
    refetchInterval: REFRESH_MS,
  });

export const useProcessCompanies = (process: ProcessKey | undefined, params: ProcessCompaniesParams) =>
  useQuery({
    queryKey: keys.list({ kind: 'companies', process, ...params }),
    queryFn: () => getProcessCompanies(process as ProcessKey, params),
    enabled: Boolean(process),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  });

/** Cada cuánto se relee una corrida que todavía no terminó. */
const RUN_IN_PROGRESS_MS = 2_000;

export const useProcessRun = (runId: string | null) =>
  useQuery({
    queryKey: [...keys.all, 'run', runId ?? ''] as const,
    queryFn: () => getProcessRun(runId ?? ''),
    enabled: Boolean(runId),
    // Mientras la corrida sigue, se relee hasta que termine.
    refetchInterval: (query) => (query.state.data && !query.state.data.finishedAt ? RUN_IN_PROGRESS_MS : false),
  });

/** `finished`: si la corrida ya terminó. Mientras no, el detalle por empresa se relee. */
export const useProcessRunCompanies = (runId: string | null, finished = true) =>
  useQuery({
    queryKey: [...keys.all, 'run-companies', runId ?? '', finished] as const,
    queryFn: () => getProcessRunCompanies(runId ?? ''),
    enabled: Boolean(runId),
    refetchInterval: finished ? false : RUN_IN_PROGRESS_MS,
  });

export const useTrace = (traceId: string) =>
  useQuery({
    queryKey: [...keys.all, 'trace', traceId] as const,
    queryFn: () => getTrace(traceId),
    enabled: traceId !== '',
    // Una traza que no existe es la respuesta: no se insiste.
    retry: false,
  });

/**
 * Tras una acción cambia lo que muestran el monitor, el listado de procesos, el historial de corridas y el estado de
 * los módulos que ve cada empresa.
 */
const useRefreshMonitor = () => {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: keys.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.platformConsole.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.processRuns.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.platformModules.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.companyModules.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.navCounters.all });
  };
};

export const useRunProcess = () => {
  const refresh = useRefreshMonitor();
  return useMutation({
    mutationFn: ({ process, body }: { process: ProcessKey; body: RunProcessBody }) => runProcess(process, body),
    // También si falla: un 409 «ya está corriendo» o «en pausa» significa que la pantalla quedó vieja.
    onSettled: refresh,
  });
};

export const usePauseProcess = () => {
  const refresh = useRefreshMonitor();
  return useMutation({
    mutationFn: ({ process, body }: { process: ProcessKey; body: PauseProcessBody }) => pauseProcess(process, body),
    onSettled: refresh,
  });
};

export const useResumeProcess = () => {
  const refresh = useRefreshMonitor();
  return useMutation({
    mutationFn: ({ process, distributorId }: { process: ProcessKey; distributorId?: string }) =>
      resumeProcess(process, distributorId),
    onSettled: refresh,
  });
};

export const useResetProcessCircuit = () => {
  const refresh = useRefreshMonitor();
  return useMutation({
    mutationFn: ({ process, distributorId }: { process: ProcessKey; distributorId: string }) =>
      resetProcessCircuit(process, distributorId),
    onSettled: refresh,
  });
};
