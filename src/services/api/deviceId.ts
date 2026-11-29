import { newUuid } from '../../utils/uuid';

export const DEVICE_ID_KEY = 'deviceId';
const KEY = DEVICE_ID_KEY;

/**
 * Identificador estable de este navegador: la API abre una sola sesión por dispositivo y la reusa en cada ingreso. No
 * es un secreto ni identifica a la persona; se guarda aparte del token para que sobreviva al cierre de sesión.
 */
export const getDeviceId = (): string => {
  const stored = localStorage.getItem(KEY);
  if (stored) return stored;
  const created = newUuid();
  localStorage.setItem(KEY, created);
  return created;
};

/** Borra lo guardado de la cuenta (token, empresa elegida…). El identificador del navegador no es de la cuenta: queda. */
export const clearAccountStorage = (): void => {
  const deviceId = getDeviceId();
  localStorage.clear();
  localStorage.setItem(KEY, deviceId);
};
