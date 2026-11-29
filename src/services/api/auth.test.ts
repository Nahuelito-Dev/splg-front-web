import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('./httpClient', () => ({ http }));

import { env } from '../../config/env';
import { closeSession, openSession, sessionRetry } from './auth';
import { clearAccountStorage, getDeviceId } from './deviceId';

/** El `deviceId` que viajó en el cuerpo de cada POST. */
const sentDeviceIds = (): string[] =>
  (http.post.mock.calls as [string, { deviceId: string }][]).map(([, body]) => body.deviceId);

const user = (type: string) => ({ user_id: 'u-1', full_name: 'Ana', role: { type } });

beforeEach(() => {
  localStorage.clear();
  http.get.mockReset();
  http.post.mockReset();
});

describe('openSession', () => {
  it('abre la sesión en /v3/auth/session con el id de este navegador, sin sesión de soporte', async () => {
    http.post.mockResolvedValue({ data: { status: 'AUTHENTICATED', user: user('admin'), session: {} } });

    await expect(openSession()).resolves.toEqual({ userId: 'u-1', fullName: 'Ana', role: 'admin' });

    expect(http.post).toHaveBeenCalledWith(
      '/auth/session',
      { deviceId: getDeviceId() },
      { baseURL: env.apiUrlV3, skipSupportSession: true, skipSessionId: true },
    );
  });

  it('guarda el sessionId que devuelve la API (por navegador); un segundo ingreso con el mismo id no lo duplica', async () => {
    http.post.mockResolvedValue({
      data: { status: 'AUTHENTICATED', user: user('admin'), session: { sessionId: 'sess-1' } },
    });
    await openSession();
    expect(localStorage.getItem('sessionId')).toBe('sess-1');
    const set = vi.spyOn(Storage.prototype, 'setItem');
    await openSession();
    expect(set).not.toHaveBeenCalledWith('sessionId', 'sess-1');
    set.mockRestore();
  });

  it('el deviceId se reusa al volver a entrar tras limpiar la cuenta', () => {
    const id = getDeviceId();
    clearAccountStorage();
    expect(getDeviceId()).toBe(id);
  });

  it('un ingreso sin usuario (alta de cliente con Google pendiente) no entra al panel', async () => {
    http.post.mockResolvedValue({
      data: { status: 'ONBOARDING_REQUIRED', user: null, session: null, profile: { email: 'x@mail.com' } },
    });

    await expect(openSession()).rejects.toMatchObject({ status: 403 });
  });

  it('ya no lee la cuenta por correo (`/users/email/:email`)', async () => {
    http.post.mockResolvedValue({ data: { user: user('super_admin') } });

    await expect(openSession()).resolves.toMatchObject({ role: 'super_admin' });

    expect(http.get).not.toHaveBeenCalled();
  });

  it('el mismo navegador manda siempre el mismo deviceId: la API reusa la sesión', async () => {
    http.post.mockResolvedValue({ data: { user: user('admin') } });

    await openSession();
    await openSession();

    const [first, second] = sentDeviceIds();
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).toBe(first);
  });

  it('una cuenta que no es de administrador no entra', async () => {
    http.post.mockResolvedValue({ data: { user: user('customer') } });

    await expect(openSession()).rejects.toMatchObject({ status: 403, message: 'No tenés permisos de administrador' });
  });

  it('el rechazo de la API llega tal cual a quien la llama', async () => {
    const rejection = new Error('401');
    http.post.mockRejectedValue(rejection);

    await expect(openSession()).rejects.toBe(rejection);
  });
});

describe('closeSession', () => {
  it('cierra la sesión de este navegador en /v3/auth/logout, sin esperar más de 5 segundos', async () => {
    const closed = { closedSessions: 1, pushTokenUnlinked: false, tokensRevoked: false };
    http.post.mockResolvedValue({ data: closed });

    await expect(closeSession()).resolves.toEqual(closed);

    expect(http.post).toHaveBeenCalledWith(
      '/auth/logout',
      { deviceId: getDeviceId() },
      { baseURL: env.apiUrlV3, skipSupportSession: true, timeout: 5000 },
    );
  });

  it('cierra la misma sesión que abrió', async () => {
    http.post.mockResolvedValue({ data: { user: user('admin') } });
    await openSession();
    await closeSession();

    const [opened, closed] = sentDeviceIds();
    expect(closed).toBe(opened);
  });
});

describe('deviceId', () => {
  it('se crea una vez y se guarda', () => {
    const id = getDeviceId();
    expect(localStorage.getItem('deviceId')).toBe(id);
    expect(getDeviceId()).toBe(id);
  });

  it('limpiar lo de la cuenta borra el token y conserva el id del navegador', () => {
    const id = getDeviceId();
    localStorage.setItem('token', 't');
    localStorage.setItem('ownedCompany', '{}');

    clearAccountStorage();

    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('ownedCompany')).toBeNull();
    expect(getDeviceId()).toBe(id);
  });
});

describe('503 SESSION_CACHE_UNAVAILABLE', () => {
  const unavailable = () =>
    Object.assign(new Error('503'), {
      isAxiosError: true,
      response: { status: 503, data: { code: 'SESSION_CACHE_UNAVAILABLE' } },
    });
  const ok = { data: { status: 'AUTHENTICATED', user: user('admin'), session: { sessionId: 'sess-9' } } };

  beforeEach(() => {
    sessionRetry.delaysMs = [0, 0];
  });

  it('reintenta y abre la sesión si la API se recupera', async () => {
    http.post.mockRejectedValueOnce(unavailable()).mockRejectedValueOnce(unavailable()).mockResolvedValueOnce(ok);
    await expect(openSession()).resolves.toMatchObject({ userId: 'u-1' });
    expect(http.post).toHaveBeenCalledTimes(3);
    expect(localStorage.getItem('sessionId')).toBe('sess-9');
  });

  it('si sigue caída tras 3 intentos dice «No pudimos abrir tu sesión, probá de nuevo»', async () => {
    http.post.mockRejectedValue(unavailable());
    await expect(openSession()).rejects.toMatchObject({
      status: 503,
      message: 'No pudimos abrir tu sesión, probá de nuevo',
    });
    expect(http.post).toHaveBeenCalledTimes(3);
  });

  it('el logout también reintenta', async () => {
    http.post.mockRejectedValueOnce(unavailable()).mockResolvedValueOnce({ data: { closedSessions: 1 } });
    await expect(closeSession()).resolves.toEqual({ closedSessions: 1 });
    expect(http.post).toHaveBeenCalledTimes(2);
  });

  it('otro error no se reintenta', async () => {
    http.post.mockRejectedValue(new Error('500'));
    await expect(openSession()).rejects.toThrow('500');
    expect(http.post).toHaveBeenCalledTimes(1);
  });
});
