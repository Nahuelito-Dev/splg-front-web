import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { House } from 'lucide-react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const side = vi.hoisted(() => ({ value: 'platform' as 'platform' | 'company' | null }));
vi.mock('../../../features/chat/useSupportSide', () => ({ useSupportSide: () => side.value }));
const api = vi.hoisted(() => ({ platform: vi.fn(), company: vi.fn() }));
vi.mock('../../../services/api/navCounters', () => ({
  getPlatformNavCounters: api.platform,
  getCompanyNavCounters: api.company,
}));

import { NavItemLink } from './NavItemLink';
import { NAV_SECTIONS, type NavItem } from './navConfig';

const itemOf = (path: string): NavItem => {
  const item = NAV_SECTIONS.flatMap((section) => section.items).find((i) => i.path === path);
  if (!item) throw new Error(`No está en el menú: ${path}`);
  return item;
};

const draw = (items: NavItem[], mini = false) => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        {items.map((item) => (
          <NavItemLink key={item.path} item={item} mini={mini} pendingCount={0} />
        ))}
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
};

const PLATFORM = ['/platform/monitoring', '/platform/support-sessions', '/distributors'].map(itemOf);
const COMPANY = itemOf('/support-access');
const SIN_NOMBRE: NavItem = { title: 'Tablero', path: '/home', icon: House };

/** Espera a que React Query termine de pedir. */
const settled = (client: QueryClient) => waitFor(() => expect(client.isFetching()).toBe(0));

beforeEach(() => {
  side.value = 'platform';
  api.platform.mockResolvedValue({ failingProcesses: 2, supportSessionsPending: 1, trialsEndingSoon: 3 });
  api.company.mockResolvedValue({ supportRequestsToApprove: 4 });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('Contadores de pendientes del menú', () => {
  it('plataforma: cada ítem muestra su número y dice qué cuenta, con un solo pedido', async () => {
    draw(PLATFORM);
    expect(await screen.findByLabelText('2 procesos automáticos con alertas')).toHaveTextContent('2');
    expect(screen.getByLabelText('1 pedido de soporte esperando a la empresa')).toHaveTextContent('1');
    expect(screen.getByLabelText('3 pruebas que vencen en 7 días o menos')).toHaveTextContent('3');
    expect(api.platform).toHaveBeenCalledTimes(1);
    expect(api.company).not.toHaveBeenCalled();
  });

  it('empresa: «Accesos de soporte» muestra los pedidos por aprobar', async () => {
    side.value = 'company';
    draw([COMPANY]);
    expect(await screen.findByLabelText('4 pedidos de soporte esperando tu aprobación')).toHaveTextContent('4');
    expect(api.platform).not.toHaveBeenCalled();
  });

  it('en el menú reducido también se ve el número', async () => {
    draw([itemOf('/platform/monitoring')], true);
    expect(await screen.findByLabelText('2 procesos automáticos con alertas')).toHaveTextContent('2');
    expect(screen.queryByText('Monitoreo')).not.toBeInTheDocument();
  });

  it('en cero no dibuja nada', async () => {
    api.platform.mockResolvedValue({ failingProcesses: 0, supportSessionsPending: 0, trialsEndingSoon: 0 });
    const client = draw(PLATFORM);
    await settled(client);
    expect(api.platform).toHaveBeenCalled();
    expect(screen.queryByLabelText(/alertas|soporte|pruebas/)).not.toBeInTheDocument();
  });

  it('un 403 no se reintenta y el ítem sigue sin número', async () => {
    api.platform.mockRejectedValue({ isAxiosError: true, response: { status: 403, data: {} } });
    const client = draw([itemOf('/platform/monitoring')]);
    await settled(client);
    expect(api.platform).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Monitoreo' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/alertas/)).not.toBeInTheDocument();
  });

  it('si el refresco falla, deja de mostrar el número viejo', async () => {
    const client = draw([itemOf('/platform/monitoring')]);
    await screen.findByLabelText('2 procesos automáticos con alertas');
    api.platform.mockRejectedValue(new Error('sin red'));
    await client.refetchQueries();
    await waitFor(() => expect(screen.queryByLabelText(/alertas/)).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Monitoreo' })).toBeInTheDocument();
  });

  it('vuelve a pedirlos cada 60 segundos', async () => {
    vi.useFakeTimers();
    try {
      draw([itemOf('/platform/monitoring')]);
      await vi.advanceTimersByTimeAsync(0);
      expect(api.platform).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(api.platform).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('fuera de su lado (soporte, empresa propia o sin permiso) no pide ni muestra', () => {
    side.value = null;
    draw([...PLATFORM, COMPANY, SIN_NOMBRE]);
    expect(api.platform).not.toHaveBeenCalled();
    expect(api.company).not.toHaveBeenCalled();
  });
});
