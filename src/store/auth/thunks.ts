import type { Dispatch } from 'redux';
import { checkingCredentials, finishCheckingCredentials, login, logOut, type LoginPayload } from './authSlice';
import { closeSession, openSession } from '../../services/api/auth';
import { errorMessage } from '../../services/api/errors';
import { loginWithEmailAndPassword, logOutFirebase, type ICredentials } from '../../firebase/providers';
import { notify } from '../../utils/notifications';
import { ownedCompany } from '../../services/api/ownedCompany';
import { clearAccountStorage } from '../../services/api/deviceId';

export const startLoginWithEmailAndPassword = ({ email, password }: ICredentials) => {
  return async (dispatch: Dispatch) => {
    dispatch(checkingCredentials());

    const result = await loginWithEmailAndPassword({ email, password });

    if (!result.ok) {
      ownedCompany.syncIdentity(null);
      dispatch(finishCheckingCredentials());
      notify.error(result.errorMessage);
      dispatch(logOut({ errorMessage: result.errorMessage }));
      return;
    }

    // El token va a localStorage ANTES de abrir la sesión en la API: http lo lee de ahí. Si la API rechaza la cuenta
    // (bloqueada, o de un cliente o un chofer), el catch limpia todo y muestra el motivo.
    localStorage.setItem('token', result.token);
    // Lo elegido por otra cuenta en este navegador no se hereda: se borra antes de la primera request de esta.
    ownedCompany.syncIdentity(result.uid);

    try {
      const { userId, fullName, role } = await openSession();

      dispatch(finishCheckingCredentials());

      const payload: LoginPayload = {
        uid: result.uid,
        userId,
        email,
        displayName: result.displayName,
        photoUrl: result.photoURL,
        fullName,
        role,
      };
      dispatch(login(payload));
    } catch (error) {
      const message = errorMessage(error);
      clearAccountStorage();
      ownedCompany.syncIdentity(null);
      dispatch(finishCheckingCredentials());
      notify.error(message);
      dispatch(logOut({ errorMessage: message }));
    }
  };
};

export const startLogOut = () => {
  return async (dispatch: Dispatch) => {
    // La API cierra la sesión de este navegador y asienta la salida mientras el token todavía sirve. Si no responde
    // (sin red, sesión ya vencida), se sale igual: el cierre local no depende de ella.
    await closeSession().catch(() => undefined);
    // Cierre voluntario: sin token guardado, `useCheckAuth` no lo toma por una sesión vencida.
    localStorage.removeItem('token');
    ownedCompany.syncIdentity(null);
    await logOutFirebase();
    dispatch(logOut({}));
  };
};
