import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { SocketContext } from '../../context/socketContextValue';
import { MemoryRouter } from 'react-router-dom';

const invalidate = vi.hoisted(() => vi.fn());
const current = vi.hoisted(() => vi.fn());
const reconnect = vi.hoisted(() => vi.fn(() => true));
vi.mock('../../services/api/distributors', () => ({ getCurrentDistributor: current }));
vi.mock('../../services/queries/queryClient', () => ({
  queryClient: { invalidateQueries: invalidate, clear: vi.fn() },
}));
vi.mock('../../store/auth/thunks', () => ({ startLogOut: () => ({ type: 'test/logout' }) }));

import { store } from '../../store/store';
import { companySuspended, login, logOut } from '../../store/auth';
import { CompanySuspended, CompanySuspendedBanner } from './CompanySuspended';

const renderIt = (ui: React.ReactElement) =>
  render(
    <Provider store={store}>
      <SocketContext.Provider
        value={{ isOnline: false, subscribe: vi.fn(), emit: vi.fn(), request: vi.fn(), reconnect }}
      >
        <MemoryRouter>{ui}</MemoryRouter>
      </SocketContext.Provider>
    </Provider>,
  );

const apiError = (status: number, data: unknown) => {
  const error = new AxiosError('fallo');
  error.response = { status, data, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } };
  return error;
};

beforeEach(() => {
  store.dispatch(login({ uid: 'u', email: 'a@b.c', fullName: 'Ana', role: 'admin' }));
  store.dispatch(companySuspended());
  invalidate.mockReset();
  current.mockReset();
  reconnect.mockClear();
});
afterEach(() => {
  cleanup();
  store.dispatch(logOut());
});

describe('empresa suspendida: pantalla del admin', () => {
  it('dice «Tu empresa está suspendida. Escribile a OrixTech» y lleva al chat con la plataforma', () => {
    renderIt(<CompanySuspended />);
    expect(screen.getByRole('alert')).toHaveTextContent('Tu empresa está suspendida');
    expect(screen.getByRole('alert')).toHaveTextContent('Escribile a OrixTech');
    expect(screen.getByRole('link', { name: 'Chat con la plataforma' })).toHaveAttribute('href', '/support');
  });

  it('«Volver a comprobar» verifica con un pedido de la empresa y, si responde, levanta el bloqueo y reintenta el socket', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    current.mockReturnValue(new Promise((r) => (resolve = r)));
    renderIt(<CompanySuspended />);
    fireEvent.click(screen.getByRole('button', { name: 'Volver a comprobar' }));
    // Mientras verifica, el bloqueo sigue y se dice.
    expect(screen.getByRole('status')).toHaveTextContent('Verificando…');
    expect(store.getState().auth.companySuspended).toBe(true);
    resolve({ id: 'c1' });
    await waitFor(() => expect(store.getState().auth.companySuspended).toBe(false));
    expect(store.getState().auth.status).toBe('authenticated');
    expect(invalidate).toHaveBeenCalled();
    expect(reconnect).toHaveBeenCalledTimes(1);
  });

  it('si la API vuelve a responder 403 COMPANY_SUSPENDED, el bloqueo se queda y no reintenta el socket', async () => {
    current.mockRejectedValue(apiError(403, { message: 'Suspendida', code: 'COMPANY_SUSPENDED' }));
    renderIt(<CompanySuspended />);
    fireEvent.click(screen.getByRole('button', { name: 'Volver a comprobar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('sigue suspendida');
    expect(store.getState().auth.companySuspended).toBe(true);
    expect(reconnect).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('un error de red al comprobar se muestra y el bloqueo se queda', async () => {
    current.mockRejectedValue(new Error('Network Error'));
    renderIt(<CompanySuspended />);
    fireEvent.click(screen.getByRole('button', { name: 'Volver a comprobar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Network Error');
    expect(store.getState().auth.companySuspended).toBe(true);
  });

  it('el aviso de A no bloquea a B si ingresa sin cierre de sesión en el medio', () => {
    expect(store.getState().auth.companySuspended).toBe(true);
    // La misma cuenta que se vuelve a chequear conserva el aviso.
    store.dispatch(login({ uid: 'u', email: 'a@b.c', fullName: 'Ana', role: 'admin' }));
    expect(store.getState().auth.companySuspended).toBe(true);
    store.dispatch(login({ uid: 'otra', email: 'b@b.c', fullName: 'Beto', role: 'admin' }));
    expect(store.getState().auth.companySuspended).toBe(false);
    expect(store.getState().auth.companySuspendedFor).toBeNull();
  });

  it('el aviso de arriba (en el chat) sólo aparece para el admin de una empresa suspendida', () => {
    const { unmount } = renderIt(<CompanySuspendedBanner />);
    expect(screen.getByRole('region', { name: 'Empresa suspendida' })).toHaveTextContent('Escribile a OrixTech');
    unmount();
    store.dispatch(login({ uid: 'u', email: 'a@b.c', fullName: 'Ana', role: 'super_admin' }));
    renderIt(<CompanySuspendedBanner />);
    expect(screen.queryByRole('region', { name: 'Empresa suspendida' })).not.toBeInTheDocument();
  });

  it('cerrar sesión borra el aviso: la próxima cuenta no lo hereda', () => {
    store.dispatch(logOut());
    expect(store.getState().auth.companySuspended).toBe(false);
  });
});
