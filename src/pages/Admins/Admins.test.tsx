import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ manageAdmins: true, needsDistributor: false }));

vi.mock('../../hooks', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  usePermissions: () => ({
    isSuperAdmin: false,
    readOnly: false,
    writeHint: undefined,
    needsDistributor: session.needsDistributor,
    operateHint: session.needsDistributor ? 'Elegí una distribuidora con «Ver como»' : undefined,
  }),
  usePermiso: () => ({ allowed: session.manageAdmins, known: true }),
}));
vi.mock('../../services/queries/admins', () => ({
  useAdmins: () => ({ data: [], isLoading: false, isFetching: false, error: null, refetch: vi.fn() }),
  useFindAdminByTerm: () => ({ data: undefined, isFetching: false, isError: false }),
}));
vi.mock('./useStaffRoleChange', () => ({ useStaffRoleChange: () => ({ allowed: false, blockedReasonFor: vi.fn() }) }));
vi.mock('./useAdminManagement', () => ({
  useAdminManagement: () => ({ stateOf: vi.fn(), remove: vi.fn(), blockedReason: undefined }),
}));
vi.mock('./components/AdminsTable', () => ({ AdminsTable: () => null }));
vi.mock('./components/CreateAdminModal', () => ({ CreateAdminModal: () => null }));
vi.mock('./components/EditAdminModal', () => ({ EditAdminModal: () => null }));
vi.mock('./components/AssignStaffRoleModal', () => ({ AssignStaffRoleModal: () => null }));

import { Admins } from './Admins';

afterEach(() => {
  cleanup();
  session.manageAdmins = true;
  session.needsDistributor = false;
});

const Search = () => <output data-testid="search">{useLocation().search}</output>;
const renderPage = () => {
  render(
    <MemoryRouter>
      <Admins />
      <Search />
    </MemoryRouter>,
  );
  return screen.getByRole('button', { name: 'Dados de baja' });
};

describe('Admins: acceso a los dados de baja', () => {
  it('con el permiso lleva a la lista de bajas de administradores', () => {
    fireEvent.click(renderPage());
    expect(screen.getByTestId('search')).toHaveTextContent('?role=admin');
  });

  it('sin `administradores.gestionar` queda apagado con el motivo y no navega', () => {
    session.manageAdmins = false;
    const button = renderPage();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('title', 'Hace falta el permiso «Gestionar los administradores»');
    fireEvent.click(button);
    expect(screen.getByTestId('search')).not.toHaveTextContent('role=admin');
  });

  it('el administrador general sin empresa elegida lo ve apagado con el motivo', () => {
    session.needsDistributor = true;
    expect(renderPage()).toHaveAttribute('title', 'Elegí una distribuidora con «Ver como»');
  });
});
