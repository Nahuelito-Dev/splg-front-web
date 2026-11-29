import { beforeEach, describe, expect, it, vi } from 'vitest';

const logOutFirebase = vi.hoisted(() => vi.fn());
const loginWithEmailAndPassword = vi.hoisted(() => vi.fn());
vi.mock('../../firebase/providers', () => ({ logOutFirebase, loginWithEmailAndPassword }));
const { openSession, closeSession } = vi.hoisted(() => ({ openSession: vi.fn(), closeSession: vi.fn() }));
vi.mock('../../services/api/auth', () => ({ openSession, closeSession }));
vi.mock('../../services/queries/queryClient', () => ({ queryClient: { clear: vi.fn() } }));
vi.mock('../../utils/notifications', () => ({ notify: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { ApiError, toApiError } from '../../services/api/errors';
import { ownedCompany } from '../../services/api/ownedCompany';
import { notify } from '../../utils/notifications';
import { startLoginWithEmailAndPassword, startLogOut } from './thunks';
import { AxiosError, AxiosHeaders } from 'axios';

const OWN = { id: 'c-own', slug: 'prueba-orixtech', name: 'Prueba' };
const credentials = { email: 'b@splg.com', password: 'x' };

describe('startLogOut', () => {
  beforeEach(() => {
    localStorage.clear();
    logOutFirebase.mockReset().mockResolvedValue(undefined);
    closeSession.mockReset().mockResolvedValue({ closedSessions: 1 });
  });

  it('avisa la salida a la API antes de borrar el token y antes del signOut de Firebase', async () => {
    localStorage.setItem('token', 'vigente');
    const order: string[] = [];
    let tokenAlAvisar: string | null = 'sin-medir';
    closeSession.mockImplementation(() => {
      order.push('api');
      tokenAlAvisar = localStorage.getItem('token');
      return Promise.resolve({ closedSessions: 1 });
    });
    logOutFirebase.mockImplementation(() => {
      order.push('firebase');
      return Promise.resolve();
    });
    const dispatch = vi.fn();

    await startLogOut()(dispatch);

    expect(order).toEqual(['api', 'firebase']);
    expect(tokenAlAvisar).toBe('vigente');
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'auth/logOut' }));
  });

  it('si la API no responde, igual se sale: token borrado, signOut y estado cerrado sin aviso', async () => {
    localStorage.setItem('token', 'vigente');
    closeSession.mockRejectedValue(new Error('sin red'));
    const dispatch = vi.fn();

    await startLogOut()(dispatch);

    expect(localStorage.getItem('token')).toBeNull();
    expect(logOutFirebase).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'auth/logOut', payload: {} });
  });

  it('borra el token antes del signOut: un cierre voluntario no se confunde con una sesión vencida', async () => {
    localStorage.setItem('token', 'viejo');
    let tokenAlSalir: string | null = 'sin-medir';
    logOutFirebase.mockImplementation(() => {
      tokenAlSalir = localStorage.getItem('token');
      return Promise.resolve();
    });
    await startLogOut()(vi.fn());
    expect(tokenAlSalir).toBeNull();
  });
});

describe('empresa propia atada a la identidad (login y logout)', () => {
  beforeEach(() => {
    localStorage.clear();
    ownedCompany.reset();
    ownedCompany.enter(OWN, 'uid-a');
    openSession.mockReset();
    closeSession.mockReset().mockResolvedValue({ closedSessions: 1 });
  });

  it('el logout la borra', async () => {
    logOutFirebase.mockResolvedValue(undefined);
    await startLogOut()(vi.fn());
    expect(ownedCompany.getStored()).toBeNull();
  });

  it('el login de otra cuenta la borra antes de validar contra la API', async () => {
    loginWithEmailAndPassword.mockResolvedValue({ ok: true, uid: 'uid-b', token: 't', displayName: 'B' });
    let duringValidation: unknown = 'sin medir';
    openSession.mockImplementation(() => {
      duringValidation = ownedCompany.getStored();
      return Promise.resolve({ fullName: 'B', role: 'super_admin' });
    });
    const dispatch = vi.fn();
    await startLoginWithEmailAndPassword(credentials)(dispatch);
    // Ya en la primera request de la cuenta nueva no queda nada de la anterior, y el login terminó bien.
    expect(duringValidation).toBeNull();
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'auth/login' }));
    expect(localStorage.getItem('ownedCompany')).toBeNull();
  });

  it('un login fallido la borra', async () => {
    loginWithEmailAndPassword.mockResolvedValue({ ok: false, errorMessage: 'Clave incorrecta' });
    await startLoginWithEmailAndPassword(credentials)(vi.fn());
    expect(ownedCompany.getStored()).toBeNull();
  });

  it('el login de la misma cuenta la conserva', async () => {
    loginWithEmailAndPassword.mockResolvedValue({ ok: true, uid: 'uid-a', token: 't', displayName: 'A' });
    openSession.mockResolvedValue({ fullName: 'A', role: 'super_admin' });
    await startLoginWithEmailAndPassword({ email: 'a@splg.com', password: 'x' })(vi.fn());
    expect(ownedCompany.getFor('uid-a')).toEqual(OWN);
  });
});

describe('el login abre la sesión en la API', () => {
  const firebaseOk = { ok: true, uid: 'uid-a', token: 'tok', displayName: 'A', photoURL: null };
  const rejection = (code: string) => {
    const error = new AxiosError('401');
    error.response = {
      status: 401,
      data: { statusCode: 401, message: 'Usuario inexistente o sin un rol válido para esta aplicación', code },
      statusText: '',
      headers: {},
      config: { headers: new AxiosHeaders() },
    };
    return toApiError(error);
  };

  beforeEach(() => {
    localStorage.clear();
    ownedCompany.reset();
    openSession.mockReset();
    loginWithEmailAndPassword.mockReset().mockResolvedValue(firebaseOk);
    vi.mocked(notify.error).mockReset();
  });

  it('con el token ya guardado, y entra con la cuenta que devuelve la sesión', async () => {
    let tokenAlAbrir: string | null = null;
    openSession.mockImplementation(() => {
      tokenAlAbrir = localStorage.getItem('token');
      return Promise.resolve({ userId: 'u-1', fullName: 'Ana', role: 'admin' });
    });
    const dispatch = vi.fn();

    await startLoginWithEmailAndPassword(credentials)(dispatch);

    expect(openSession).toHaveBeenCalledTimes(1);
    expect(tokenAlAbrir).toBe('tok');
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'auth/login',
      payload: {
        uid: 'uid-a',
        userId: 'u-1',
        email: 'b@splg.com',
        displayName: 'A',
        photoUrl: null,
        fullName: 'Ana',
        role: 'admin',
      },
    });
  });

  it('si Firebase rechaza la clave no se llama a la API', async () => {
    loginWithEmailAndPassword.mockResolvedValue({
      ok: false,
      errorMessage: 'El email o la contraseña no son correctos.',
    });

    await startLoginWithEmailAndPassword(credentials)(vi.fn());

    expect(openSession).not.toHaveBeenCalled();
  });

  it.each([
    [
      'INVALID_CLIENT_SOURCE_ROLE',
      'Esta cuenta es de cliente o de chofer: usá la app. El panel es para administradores',
    ],
    ['ACCOUNT_BLOCKED', 'Tu cuenta está bloqueada. Contactá al administrador'],
    [
      'USER_NOT_FOUND',
      'No hay una cuenta del panel con ese correo. Si recién te dieron de alta, pedile al administrador que la revise',
    ],
  ])('un rechazo %s vuelve al login con el motivo real y sin nada guardado de la cuenta', async (code, message) => {
    openSession.mockRejectedValue(rejection(code));
    const dispatch = vi.fn();

    await startLoginWithEmailAndPassword(credentials)(dispatch);

    expect(notify.error).toHaveBeenCalledWith(message);
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'auth/logOut', payload: { errorMessage: message } });
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'auth/login' }));
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('un rechazo conserva el id del navegador (no es de la cuenta)', async () => {
    localStorage.setItem('deviceId', 'navegador-1');
    openSession.mockRejectedValue(new ApiError(401, ['x'], 'ACCOUNT_BLOCKED'));

    await startLoginWithEmailAndPassword(credentials)(vi.fn());

    expect(localStorage.getItem('deviceId')).toBe('navegador-1');
  });
});
