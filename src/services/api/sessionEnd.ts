import { store } from '../../store/store';
import { logOut } from '../../store/auth';
import { logOutFirebase } from '../../firebase/providers';
import { queryClient } from '../queries/queryClient';
import { markSessionLost, sessionLostMessage } from './panelSession';
import { supportMode } from './supportMode';
import { ownedCompany } from './ownedCompany';

/**
 * Cierre local completo de la sesión del panel, sin llamar a la API: token, caché, modo soporte, empresa propia (que
 * no se reenvían en el próximo ingreso), estado de auth y sesión de Firebase. Es idempotente.
 */
export const closeLocalSession = (message?: string): void => {
  localStorage.removeItem('token');
  queryClient.clear();
  supportMode.reset();
  ownedCompany.reset();
  store.dispatch(logOut(message ? { errorMessage: message } : {}));
  void logOutFirebase().catch(() => undefined);
};

/**
 * La API dio por terminada la sesión de este navegador (`SESSION_REPLACED`, `SESSION_CLOSED`…) o el socket avisó
 * (`session:replaced`, `session:closed`): se deja el motivo para las demás pestañas y se vuelve al login con él.
 */
export const endSessionByApi = (code: string): void => {
  const message = sessionLostMessage(code);
  markSessionLost(message);
  closeLocalSession(message);
};
