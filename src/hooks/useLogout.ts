import { useCallback } from 'react';
import { DEVICE_ID_KEY } from '../services/api/deviceId';
import { queryClient } from '../services/queries/queryClient';
import { startLogOut } from '../store/auth/thunks';
import { THEME_MODE_KEY } from '../theme/themeMode';
import { confirmDiscardChanges } from '../utils/unsavedChanges';
import { useAppDispatch } from './reduxHooks';

/** Si el menú lateral está reducido a íconos. */
export const NAV_MINI_KEY = 'navMini';

/** Si las tablas se ven con filas más bajas. */
export const TABLE_DENSE_KEY = 'tableDense';

/** Lo del dispositivo sobrevive al cierre de sesión: las preferencias y el identificador del navegador, con el que la API cierra la sesión que abrió. */
const DEVICE_KEYS = [THEME_MODE_KEY, NAV_MINI_KEY, TABLE_DENSE_KEY, DEVICE_ID_KEY];

/** Cierra la sesión (con cambios sin guardar, confirma antes de limpiar nada). Las preferencias del dispositivo (tema, menú reducido) se guardan antes de limpiar y se vuelven a poner. */
export const useLogout = () => {
  const dispatch = useAppDispatch();
  return useCallback(async () => {
    if (!(await confirmDiscardChanges())) return;
    // Primero se avisa a la API con el token y el `sessionId` todavía guardados (y las otras pestañas no se enteran a mitad
    // de camino); recién cuando terminó se limpia lo de la cuenta.
    await dispatch(startLogOut());
    const kept = DEVICE_KEYS.map((key) => [key, localStorage.getItem(key)] as const);
    localStorage.clear();
    kept.forEach(([key, value]) => {
      if (value !== null) localStorage.setItem(key, value);
    });
    // Sin la caché de la cuenta que sale: el que entre después en la misma pestaña no ve sus datos (su bandeja, por ejemplo).
    queryClient.clear();
  }, [dispatch]);
};
