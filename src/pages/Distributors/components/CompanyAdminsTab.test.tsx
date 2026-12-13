import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompanyAdminV3 } from '../../../services/api/types';

const api = vi.hoisted(() => ({ create: vi.fn(), link: vi.fn(), block: vi.fn() }));
vi.mock('../../../services/queries/platformConsole', () => ({
  useCreateCompanyAdmin: () => ({ mutate: api.create, isPending: false }),
  useSendCompanyAdminAccessLink: () => ({ mutate: api.link, isPending: false }),
  useBlockCompanyAdmin: () => ({ mutate: api.block, isPending: false }),
}));
vi.mock('../../../utils/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

import { notify } from '../../../utils/notifications';
import { CompanyAdminsTab } from './CompanyAdminsTab';

const admin = (over: Partial<CompanyAdminV3> = {}): CompanyAdminV3 => ({
  userId: 'u1',
  name: 'Ana Admin',
  email: 'ana@gasandino.com',
  staffRole: 'Dueño',
  blocked: false,
  lastLoginAt: '2026-12-01T12:00:00.000Z',
  pendingAccess: false,
  lastActive: false,
  ...over,
});
const setup = (admins: CompanyAdminV3[]) =>
  render(
    <MemoryRouter>
      <CompanyAdminsTab companyId="c1" companyName="Gas Andino" admins={admins} />
    </MemoryRouter>,
  );
const choose = (item: RegExp) => {
  fireEvent.click(screen.getByRole('button', { name: /acciones/i }));
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
};
const confirmWith = (button: string, reason = 'Perdió el acceso a su correo') => {
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: reason } });
  fireEvent.click(within(dialog).getByRole('button', { name: button }));
};

beforeEach(() => Object.values(api).forEach((fn) => fn.mockReset()));
afterEach(cleanup);

describe('CompanyAdminsTab', () => {
  it('avisa cuando nadie puede entrar a la empresa', () => {
    setup([admin({ blocked: true })]);
    expect(screen.getByRole('alert')).toHaveTextContent('Nadie puede entrar al panel de esta empresa');
    cleanup();
    setup([admin()]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('envía el enlace de acceso con el motivo', () => {
    setup([admin()]);
    choose(/Enviar enlace de acceso/);
    confirmWith('Enviar enlace');
    expect(api.link).toHaveBeenCalledWith({ userId: 'u1', reason: 'Perdió el acceso a su correo' }, expect.anything());
  });

  it('bloquea y desbloquea pidiendo motivo', () => {
    setup([admin()]);
    choose(/^Bloquear/);
    confirmWith('Bloquear', 'no');
    expect(api.block).not.toHaveBeenCalled();
    confirmWith('Bloquear', 'Lo pidió el dueño');
    expect(api.block).toHaveBeenCalledWith(
      { userId: 'u1', blocked: true, reason: 'Lo pidió el dueño' },
      expect.anything(),
    );
    cleanup();
    setup([admin({ blocked: true })]);
    choose(/^Desbloquear/);
    confirmWith('Desbloquear', 'Volvió a trabajar');
    expect(api.block).toHaveBeenLastCalledWith(
      { userId: 'u1', blocked: false, reason: 'Volvió a trabajar' },
      expect.anything(),
    );
  });

  it('no deja bloquear al último que puede entrar, y dice por qué', () => {
    setup([admin({ lastActive: true })]);
    choose(/Bloquear.*último que puede entrar/);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('el rechazo de la API queda a la vista en el diálogo', () => {
    api.block.mockImplementation((_v: unknown, o: { onError: (e: Error) => void }) =>
      o.onError(new Error('Es el último')),
    );
    setup([admin()]);
    choose(/^Bloquear/);
    confirmWith('Bloquear', 'Lo pidió el dueño');
    expect(within(screen.getByRole('dialog')).getByText('Es el último')).toBeInTheDocument();
  });

  it('da de alta un administrador sin pedir contraseña', async () => {
    api.create.mockImplementation((_v: unknown, o: { onSuccess: () => void }) => o.onSuccess());
    setup([]);
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo administrador' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByLabelText(/contraseña/i)).not.toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText(/Nombre completo/), { target: { value: 'Luz Díaz' } });
    fireEvent.change(dialog.getByLabelText(/Correo/), { target: { value: 'luz@gasandino.com' } });
    fireEvent.change(dialog.getByLabelText(/Motivo/), { target: { value: 'La empresa quedó sin acceso' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Dar de alta' }));
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith(
        { fullName: 'Luz Díaz', email: 'luz@gasandino.com', reason: 'La empresa quedó sin acceso' },
        expect.anything(),
      ),
    );
    expect(notify.success).toHaveBeenCalledWith(expect.stringContaining('luz@gasandino.com'));
  });
});
