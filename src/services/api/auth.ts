import { env } from '../../config/env';
import { getDeviceId } from './deviceId';
import { ApiError } from './errors';
import { http } from './httpClient';
import type { AbrirSesionBody, CerrarSesionBody, SesionAbierta, SesionCerrada } from './types';

export interface AdminInfo {
  /** Id interno (`user_id`): el que se manda a Sentry, nunca el correo. */
  userId: string;
  fullName: string | null;
  role: 'admin' | 'super_admin';
}

/** Lo que tarda como mucho el aviso de salida: el cierre de sesión no espera a una API que no responde. */
const LOGOUT_TIMEOUT_MS = 5000;

/**
 * Llamadas de la cuenta, no de una empresa: van sin `X-Support-Session` ni `X-Distributor` (una sesión de soporte que
 * terminó no puede tirar abajo el ingreso ni la salida; ver httpClient).
 */
const ACCOUNT = { baseURL: env.apiUrlV3, skipSupportSession: true };

/**
 * POST /v3/auth/session. El paso de ingreso: se llama después del `signIn` de Firebase y al abrir el panel con la
 * sesión guardada. La API abre (o reusa) la sesión de este navegador, deja asentado el ingreso y devuelve la cuenta.
 * Sólo admin y super_admin entran al panel: a cualquier otro rol la API le responde 401 `INVALID_CLIENT_SOURCE_ROLE`.
 */
export const openSession = async (): Promise<AdminInfo> => {
  const body: AbrirSesionBody = { deviceId: getDeviceId() };
  const { data } = await http.post<SesionAbierta>('/auth/session', body, ACCOUNT);
  // Sin usuario es un alta de cliente con Google pendiente (`ONBOARDING_REQUIRED`): el panel no es para clientes.
  const { user } = data;
  const roleType = user?.role?.type;
  if (!user || (roleType !== 'admin' && roleType !== 'super_admin')) {
    throw new ApiError(403, ['No tenés permisos de administrador']);
  }
  return { userId: user.user_id, fullName: user.full_name, role: roleType };
};

/**
 * POST /v3/auth/logout. Cierra la sesión de este navegador en la API y deja asentada la salida. Va antes del
 * `signOut` de Firebase, mientras el token todavía sirve.
 */
export const closeSession = async (): Promise<SesionCerrada> => {
  const body: CerrarSesionBody = { deviceId: getDeviceId() };
  const { data } = await http.post<SesionCerrada>('/auth/logout', body, { ...ACCOUNT, timeout: LOGOUT_TIMEOUT_MS });
  return data;
};
