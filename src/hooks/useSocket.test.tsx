import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  const listeners = new Map<string, ((...args: unknown[]) => void)[]>();
  return {
    listeners,
    socket: {
      connected: false,
      auth: {},
      on: (event: string, handler: (...args: unknown[]) => void) => {
        listeners.set(event, [...(listeners.get(event) ?? []), handler]);
      },
      off: vi.fn(),
      connect: vi.fn(),
      disconnect: vi.fn(),
      removeAllListeners: vi.fn(),
    },
    fire: (event: string, ...args: unknown[]) => listeners.get(event)?.forEach((handler) => handler(...args)),
  };
});

vi.mock('socket.io-client', () => ({ io: () => fake.socket }));

import { store } from '../store/store';
import { login, logOut } from '../store/auth';
import { MAX_MANUAL_RECONNECTS, useSocket } from './useSocket';

afterEach(() => {
  fake.listeners.clear();
  vi.clearAllMocks();
});

describe('useSocket: cortes del servidor', () => {
  it('con el token vencido vuelve a conectar (con un token nuevo)', () => {
    renderHook(() => useSocket('/admin'));
    fake.fire('server:session-expired', {});
    fake.fire('disconnect', 'io server disconnect');
    expect(fake.socket.connect).toHaveBeenCalledTimes(1);
  });

  it('con el acceso revocado no reconecta', () => {
    renderHook(() => useSocket('/admin'));
    fake.fire('server:access-revoked', { motivo: 'bloqueo' });
    fake.fire('disconnect', 'io server disconnect');
    expect(fake.socket.connect).not.toHaveBeenCalled();
  });

  it('un corte del servidor sin aviso (handshake rechazado) no reconecta en bucle', () => {
    renderHook(() => useSocket('/admin'));
    fake.fire('server:session-expired', {});
    fake.fire('disconnect', 'io server disconnect');
    fake.fire('disconnect', 'io server disconnect');
    expect(fake.socket.connect).toHaveBeenCalledTimes(1);
  });
});

describe('useSocket: empresa suspendida', () => {
  const asRole = (role: string) => store.dispatch(login({ uid: 'u', email: 'a@b.c', fullName: 'Ana', role }));
  afterEach(() => {
    store.dispatch(logOut());
  });

  it('server:access-revoked con COMPANY_SUSPENDED marca la empresa del admin como suspendida y no reconecta', () => {
    asRole('admin');
    renderHook(() => useSocket('/admin'));
    fake.fire('server:access-revoked', { code: 'COMPANY_SUSPENDED' });
    fake.fire('disconnect', 'io server disconnect');
    expect(store.getState().auth.companySuspended).toBe(true);
    expect(fake.socket.connect).not.toHaveBeenCalled();
  });

  it('server:auth-rejected con COMPANY_SUSPENDED (al reconectar) también', () => {
    asRole('admin');
    renderHook(() => useSocket('/admin'));
    fake.fire('server:auth-rejected', { code: 'COMPANY_SUSPENDED' });
    expect(store.getState().auth.companySuspended).toBe(true);
  });

  it('otro motivo de revocación (bloqueo) o un rol que no es admin no lo marca', () => {
    asRole('admin');
    renderHook(() => useSocket('/admin'));
    fake.fire('server:access-revoked', { code: 'ACCOUNT_BLOCKED' });
    fake.fire('server:access-revoked', undefined);
    expect(store.getState().auth.companySuspended).toBe(false);
    store.dispatch(logOut());
    asRole('super_admin');
    fake.fire('server:access-revoked', { code: 'COMPANY_SUSPENDED' });
    expect(store.getState().auth.companySuspended).toBe(false);
  });
});

describe('useSocket: reintento del handshake tras reactivar', () => {
  it('reconnect vuelve a conectar con la misma autenticación', () => {
    const { result } = renderHook(() => useSocket('/admin'));
    fake.fire('server:access-revoked', { code: 'COMPANY_SUSPENDED' });
    fake.fire('disconnect', 'io server disconnect');
    expect(result.current.reconnect()).toBe(true);
    expect(fake.socket.connect).toHaveBeenCalledTimes(1);
  });

  it('con tope: tras 3 intentos sin lograr conexión no insiste, y una conexión lograda lo rehabilita', () => {
    const { result } = renderHook(() => useSocket('/admin'));
    for (let i = 0; i < MAX_MANUAL_RECONNECTS; i += 1) expect(result.current.reconnect()).toBe(true);
    expect(result.current.reconnect()).toBe(false);
    expect(fake.socket.connect).toHaveBeenCalledTimes(MAX_MANUAL_RECONNECTS);
    act(() => fake.fire('connect'));
    fake.socket.connected = false;
    expect(result.current.reconnect()).toBe(true);
  });

  it('no reintenta si ya está conectado o intentando', () => {
    const { result } = renderHook(() => useSocket('/admin'));
    fake.socket.connected = true;
    expect(result.current.reconnect()).toBe(false);
    fake.socket.connected = false;
    (fake.socket as { active?: boolean }).active = true;
    expect(result.current.reconnect()).toBe(false);
    (fake.socket as { active?: boolean }).active = false;
    expect(fake.socket.connect).not.toHaveBeenCalled();
  });
});
