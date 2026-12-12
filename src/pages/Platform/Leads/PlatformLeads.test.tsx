import '@testing-library/jest-dom/vitest';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ok, renderPage } from '../../../test/pageTest';

const params = vi.hoisted(() => vi.fn());
vi.mock('../../../common/components/ui/ResponsiveTable', () => import('../../../test/responsiveTableStub'));
vi.mock('../../../services/queries/leads', () => ({
  useLeads: (filters: unknown) => {
    params(filters);
    return ok({ items: [], total: 1, counts: { new: 1, customer: 2, discarded: 1 } });
  },
  useLeadAssignees: () => ok([]),
}));
vi.mock('./components/CreateLeadModal', () => ({ CreateLeadModal: () => null }));
vi.mock('./components/LeadDetailDrawer', () => ({ LeadDetailDrawer: () => null }));

import { PlatformLeads } from './PlatformLeads';

afterEach(() => {
  cleanup();
  params.mockReset();
});

describe('filtros de leads en la dirección', () => {
  it('filtra por el estado y el origen de la dirección', () => {
    renderPage(<PlatformLeads />, { url: '/platform/leads?status=new&source=landing_form' });
    expect(params).toHaveBeenLastCalledWith(expect.objectContaining({ status: ['new'], source: ['landing_form'] }));
    expect(screen.getByRole('button', { name: /quitar.*estado: nuevo/i })).toBeInTheDocument();
  });

  it('un estado o un origen que no existe se ignora y la pantalla abre igual', () => {
    renderPage(<PlatformLeads />, { url: '/platform/leads?status=new,discarded&source=otro' });
    expect(params).toHaveBeenLastCalledWith(expect.objectContaining({ status: undefined, source: undefined }));
    expect(screen.getByRole('button', { name: 'Nuevo lead' })).toBeInTheDocument();
  });

  it('«Todos» suma las pestañas aunque haya un estado elegido', () => {
    renderPage(<PlatformLeads />, { url: '/platform/leads?status=new' });
    expect(screen.getByRole('tab', { name: /todos/i })).toHaveTextContent('4');
  });
});
