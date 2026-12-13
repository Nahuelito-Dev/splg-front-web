import { act, cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../common/layout', () => ({ DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../common/layout/RouteProgressBar', () => ({ RouteProgressBar: () => null }));
vi.mock('../common/components/Spinner', () => ({ CheckingAuth: () => <p>Revisando la sesión</p> }));
vi.mock('../hooks/useSupportEndedEvent', () => ({ useSupportEndedEvent: vi.fn() }));
const sync = vi.hoisted(() => vi.fn());
vi.mock('../services/queries/supportSessions', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useSupportModeSync: (enabled: boolean) => sync(enabled) as unknown,
}));

vi.mock('../pages/Platform/Leads/components/LeadDetailDrawer', () => ({
  LeadDetailDrawer: ({ open, leadId }: { open: boolean; leadId: string | null }) =>
    open ? <p>Ficha del lead {leadId}</p> : null,
}));

import { store } from '../store/store';
import { companyReactivated, companySuspended, login } from '../store/auth';
import { supportMode } from '../services/api/supportMode';
import { DashboardRoutes } from './DashboardRoutes';

const renderAt = (url: string) =>
  render(
    <Provider store={store}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[url]}>
          <DashboardRoutes />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>,
  );

afterEach(cleanup);

describe('DashboardRoutes', () => {
  it('ignora un expireTimestamp vencido: la sesión la decide Firebase, no una marca local', () => {
    store.dispatch(login({ uid: 'u', email: 'a@b.c', fullName: 'Ana', role: 'admin' }));
    localStorage.setItem('expireTimestamp', String(Date.now() - 3600_000));
    renderAt('/nada');
    expect(store.getState().auth.status).toBe('authenticated');
    expect(sync).toHaveBeenLastCalledWith(false);
  });

  it('el administrador general espera a saber si está en modo soporte y, sin sesión, no ve pedidos ni por URL', () => {
    supportMode.reset();
    store.dispatch(login({ uid: 'u', email: 's@b.c', fullName: 'Sol', role: 'super_admin' }));
    renderAt('/orders');
    expect(sync).toHaveBeenLastCalledWith(true);
    expect(screen.getByText('Revisando la sesión')).toBeInTheDocument();
    act(() => supportMode.update(null));
    expect(screen.getByText('Es una pantalla de una empresa')).toBeInTheDocument();
  });

  it('el enlace del correo de un lead abre el listado con su ficha', async () => {
    supportMode.reset();
    store.dispatch(login({ uid: 'u', email: 's@b.c', fullName: 'Sol', role: 'super_admin' }));
    renderAt('/platform/leads/l-1');
    act(() => supportMode.update(null));
    expect(await screen.findByText('Ficha del lead l-1', undefined, { timeout: 10_000 })).toBeInTheDocument();
  }, 15_000);

  describe('empresa suspendida', () => {
    afterEach(() => {
      store.dispatch(companyReactivated());
    });

    it('el admin ve «Tu empresa está suspendida» en cualquier pantalla de la empresa, sin errores sueltos', () => {
      store.dispatch(login({ uid: 'u', email: 'a@b.c', fullName: 'Ana', role: 'admin' }));
      store.dispatch(companySuspended());
      renderAt('/orders');
      expect(screen.getByRole('alert')).toHaveTextContent('Tu empresa está suspendida');
      expect(screen.getByRole('link', { name: 'Chat con la plataforma' })).toHaveAttribute('href', '/support');
      expect(store.getState().auth.status).toBe('authenticated');
    });

    it('el chat con la plataforma (/support) sigue andando: no se tapa con la pantalla', () => {
      store.dispatch(login({ uid: 'u', email: 'a@b.c', fullName: 'Ana', role: 'admin' }));
      store.dispatch(companySuspended());
      renderAt('/support');
      expect(screen.queryByText('Tu empresa está suspendida')).not.toBeInTheDocument();
    });

    it('sin la suspensión, el admin ve el panel normal', () => {
      store.dispatch(login({ uid: 'u', email: 'a@b.c', fullName: 'Ana', role: 'admin' }));
      renderAt('/nada');
      expect(screen.queryByText('Tu empresa está suspendida')).not.toBeInTheDocument();
    });
  });
});
