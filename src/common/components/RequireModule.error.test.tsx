import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as ModulesApi from '../../services/api/modules';

const api = vi.hoisted(() => ({ getCompanyModules: vi.fn() }));
vi.mock('../../services/api/modules', async (importOriginal) => ({
  ...(await importOriginal<typeof ModulesApi>()),
  getCompanyModules: api.getCompanyModules,
}));
vi.mock('../../services/queries/companyContext', () => ({ useCompanyContext: () => 'company:uid-1' }));
vi.mock('../../hooks', () => ({ usePermissions: () => ({ mode: 'company' }) }));

import { useCompanyModules } from '../../services/queries/modules';
import { RequireModule } from './RequireModule';

/** Una pantalla de módulo que también lee los módulos (como las tarjetas de adentro). */
const PantallaQueLeeModulos = () => {
  useCompanyModules();
  return <p>Pantalla del lector</p>;
};

afterEach(() => {
  cleanup();
  api.getCompanyModules.mockReset();
});

describe('RequireModule con la consulta real cuando la API falla', () => {
  it('un 500 de los módulos no hace pedir sin parar: deja pasar y la pantalla queda montada', async () => {
    api.getCompanyModules.mockRejectedValue(new Error('500'));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/document-readings']}>
          <Routes>
            <Route element={<RequireModule module="document_reading" />}>
              <Route path="/document-readings" element={<PantallaQueLeeModulos />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Pantalla del lector')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 300));
    await waitFor(() => expect(screen.getByText('Pantalla del lector')).toBeInTheDocument());
    // El pedido inicial y, a lo sumo, la relectura de la pantalla al montarse; nunca un bucle.
    expect(api.getCompanyModules.mock.calls.length).toBeLessThanOrEqual(2);
    client.clear();
  });
});
