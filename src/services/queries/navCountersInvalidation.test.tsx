import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useDeleteDistributor } from './distributors';
import { useCreateOnboarding } from './onboarding';
import { useChangeCompanyStatus } from './platformConsole';
import { usePauseProcess, useResetProcessCircuit, useResumeProcess, useRunProcess } from './processMonitor';
import { queryKeys } from './queryKeys';
import { useCutSupportSession, useEndSupportSession, useRequestSupportSession } from './supportSessions';

const mocked = vi.hoisted(() => (names: string[]) => async (importOriginal: () => Promise<unknown>) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  ...Object.fromEntries(names.map((name) => [name, vi.fn().mockResolvedValue({})])),
}));
vi.mock('../api/distributors', mocked(['deleteDistributor']));
vi.mock('../api/onboarding', mocked(['createOnboarding']));
vi.mock('../api/platformConsole', mocked(['changeCompanyStatus']));
vi.mock('../api/processMonitor', mocked(['runProcess', 'pauseProcess', 'resumeProcess', 'resetProcessCircuit']));
vi.mock('../api/supportSessions', mocked(['requestSupportSession', 'endSupportSession']));

type AnyMutation = () => { mutate: (variables: never) => void; isSuccess: boolean };

describe('las acciones que cambian un pendiente refrescan los contadores del menú', () => {
  it.each<[string, AnyMutation]>([
    ['correr un proceso', useRunProcess],
    ['pausar un proceso', usePauseProcess],
    ['reanudar un proceso', useResumeProcess],
    ['reiniciar un circuito', useResetProcessCircuit],
    ['pedir acceso de soporte', useRequestSupportSession],
    ['retirar el pedido de soporte', useEndSupportSession],
    ['cortar una sesión de soporte', useCutSupportSession],
    ['cambiar el estado de una empresa', useChangeCompanyStatus],
    ['dar de baja una empresa', useDeleteDistributor],
    ['dar de alta una empresa', useCreateOnboarding],
  ])('%s', async (_, useAction) => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(useAction, { wrapper });
    act(() => result.current.mutate({ id: 'x', process: 'x', body: {} } as never));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.navCounters.all });
  });
});
