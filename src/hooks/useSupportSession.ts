import { useSyncExternalStore } from 'react';
import { supportMode, type SupportModeState } from '../services/api/supportMode';
import type { SupportScope } from '../services/api/supportSessions';

/** El modo soporte del administrador general: si la API ya respondió, y la sesión activa o el pedido pendiente. */
export const useSupportSession = () => {
  const { loaded, session }: SupportModeState = useSyncExternalStore(supportMode.subscribe, supportMode.getState);
  return {
    loaded,
    session,
    /** La sesión activa (la que viaja en `X-Support-Session`), o `null`. */
    active: session?.status === 'active' ? session : null,
    /** El pedido esperando la aprobación de la empresa, o `null`. */
    pending: session?.status === 'pending' ? session : null,
  };
};

export const PERSONAL_DATA_HINT =
  'Teléfonos, correos, documentos y direcciones salen tapados, y las ubicaciones, aproximadas: para verlos, pedí otro acceso con «Datos personales»';
export const SUPPORT_PHONE_HINT = 'Este acceso de soporte no incluye datos personales';
export const SUPPORT_FILES_HINT = 'Este acceso de soporte no incluye archivos ni PDF: pedí otro con ese alcance';
export const SUPPORT_EXPORTS_HINT = 'Este acceso de soporte no incluye exportes: pedí otro con ese alcance';

const HINT_BY_SCOPE: Record<SupportScope, string> = {
  personal_data: SUPPORT_PHONE_HINT,
  files: SUPPORT_FILES_HINT,
  exports: SUPPORT_EXPORTS_HINT,
};

/**
 * En modo soporte, usar un dato de contacto (sale tapado), ver archivos y bajar exportes o PDF necesita el alcance aprobado (`personal_data`, `files`, `exports`): si no, la
 * API lo oculta o responde 403 `SUPPORT_SCOPE_REQUIRED`. Devuelve el motivo para apagar el control, o `undefined`. Sólo mira la
 * sesión de soporte (no la cuenta): la tiene únicamente el administrador general.
 */
export const useSupportScopeHint = (scope: SupportScope): string | undefined => {
  const { active } = useSupportSession();
  if (!active || active.scope.includes(scope)) return undefined;
  return HINT_BY_SCOPE[scope];
};
