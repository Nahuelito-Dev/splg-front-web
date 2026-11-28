import { ApiError, ACCOUNT_RULE_MESSAGES, toApiError } from '../../services/api/errors';
import type { RemovedUser, RemovedUserRole } from '../../services/api/users';

export const REMOVED_ROLE_LABELS: Record<RemovedUserRole, string> = {
  delivery: 'Chofer',
  admin: 'Administrador',
};

/** Los permisos que la API pide para ver (y restaurar) las bajas de cada rol. */
export const REMOVED_ROLE_PERMISOS: Record<RemovedUserRole, { code: string; label: string }> = {
  delivery: { code: 'personal.gestionar', label: 'Gestionar el personal' },
  admin: { code: 'administradores.gestionar', label: 'Gestionar los administradores' },
};

/** Por qué `canRestore` es falso (`restoreBlockedReason` de la API), dicho para quien opera el panel. */
const BLOCKED_REASON_MESSAGES: Readonly<Record<string, string>> = {
  ...ACCOUNT_RULE_MESSAGES,
  STAFF_ROLE_TARGET_OUTRANKS:
    'Su rol tiene más permisos que el tuyo: lo restaura un administrador con un rol igual o mayor',
  PERMISSION_DENIED: 'Tu rol no tiene el permiso para restaurar a este perfil',
};

const GENERIC_BLOCKED_REASON = 'Esta cuenta no se puede restaurar por ahora';

/** El motivo en castellano de un «Restaurar» apagado; `undefined` si se puede. */
export const restoreBlockedMessage = (user: Pick<RemovedUser, 'canRestore' | 'restoreBlockedReason'>) => {
  if (user.canRestore) return undefined;
  return (user.restoreBlockedReason && BLOCKED_REASON_MESSAGES[user.restoreBlockedReason]) || GENERIC_BLOCKED_REASON;
};

/** El diálogo de «Restaurar»: qué vuelve. */
export const restoreConfirmation = (user: Pick<RemovedUser, 'fullName' | 'role'>) => {
  const name = user.fullName ?? (user.role === 'admin' ? 'el administrador' : 'el chofer');
  return {
    title: user.role === 'admin' ? '¿Restaurar al administrador?' : '¿Restaurar al chofer?',
    text: `Vuelven la cuenta de ${name} (con su acceso), su legajo y el vehículo que le liberó la baja. Cuenta para el tope de personal de tu plan.`,
    confirmText: 'Restaurar',
  };
};

/** Un 404 al restaurar es que otro administrador ya la restauró o la cuenta cambió: la lista se actualiza sola. */
export const restoreError = (error: unknown): ApiError => {
  const apiError = toApiError(error);
  return apiError.status === 404
    ? new ApiError(404, ['Esta cuenta ya no está como la veías: se actualizó la lista, volvé a intentarlo'])
    : apiError;
};
