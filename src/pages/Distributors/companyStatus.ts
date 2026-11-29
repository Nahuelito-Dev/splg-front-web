import { z } from 'zod';
import type { CompanyListItem } from '../../services/api/types';
import { COMPANY_STATE, labelOf } from '../../utils/statusLabels';

/** Los estados que la plataforma puede asignar (`POST /v3/platform/companies/:id/status`). */
export type ManagedStatus = 'active' | 'trial' | 'suspended';

/** Lo mínimo de una empresa para mostrar y cambiar su estado (sale del listado o de la ficha). */
export type CompanyRef = Pick<CompanyListItem, 'id' | 'name' | 'status' | 'subscriptionStatus' | 'ownedByPlatform'>;

export type CompanyState = NonNullable<CompanyListItem['subscriptionStatus']>;

/** El estado real: el de la suscripción; con una API que no lo informa, el reflejo `status`. */
export const stateOf = (company: Pick<CompanyRef, 'status' | 'subscriptionStatus'>): CompanyState =>
  company.subscriptionStatus ?? company.status;

export const stateLabel = (company: Pick<CompanyRef, 'status' | 'subscriptionStatus'>) =>
  labelOf(COMPANY_STATE, stateOf(company));

export const REASON_MIN = 5;
export const REASON_MAX = 500;

/** La misma regla del back (`ChangeCompanyStatusDto`): el motivo, sin espacios de las puntas, de 5 a 500 caracteres. */
export const statusReasonSchema = z
  .string()
  .trim()
  .min(REASON_MIN, `El motivo tiene que tener al menos ${REASON_MIN} caracteres`)
  .max(REASON_MAX, `El motivo admite hasta ${REASON_MAX} caracteres`);

export const validateStatusReason = (reason: string): string | undefined => {
  const result = statusReasonSchema.safeParse(reason);
  return result.success ? undefined : result.error.issues[0]?.message;
};

export interface StatusAction {
  target: ManagedStatus;
  /** Lo que dice el botón o el ítem del menú. */
  label: string;
  danger: boolean;
}

const SUSPEND: StatusAction = { target: 'suspended', label: 'Suspender', danger: true };
const TRIAL: StatusAction = { target: 'trial', label: 'Pasar a prueba', danger: false };

/**
 * Las transiciones válidas del back: activa ↔ en prueba, activa o en prueba → suspendida, suspendida → activa o en
 * prueba. Los estados de facturación (deuda, restricción, baja) no se cambian desde acá, y la empresa propia de la
 * plataforma no se suspende.
 */
export const statusActionsOf = (company: CompanyRef): StatusAction[] => {
  const state = stateOf(company);
  const actions: StatusAction[] = [];
  if (state === 'active') actions.push(TRIAL);
  if (state === 'trial') actions.push({ target: 'active', label: 'Pasar a activa', danger: false });
  if (state === 'suspended') {
    actions.push({ target: 'active', label: 'Reactivar', danger: false }, TRIAL);
  }
  if ((state === 'active' || state === 'trial') && !company.ownedByPlatform) actions.push(SUSPEND);
  return actions;
};

/** Qué pasa al confirmar, para el diálogo. */
export const statusChangeText = (company: Pick<CompanyRef, 'name'>, target: ManagedStatus): string => {
  if (target === 'suspended') {
    return `«${company.name}» no va a poder operar: sus administradores, choferes y clientes quedan sin acceso (el chat con la plataforma sigue andando). Se corta el acceso de su personal y queda en el historial.`;
  }
  if (target === 'trial') return `«${company.name}» pasa a estar en prueba y sigue operando. Queda en el historial.`;
  return `«${company.name}» vuelve a operar con normalidad. Queda en el historial.`;
};

export const statusChangedMessage = (target: ManagedStatus): string =>
  target === 'suspended' ? 'Empresa suspendida' : target === 'trial' ? 'Empresa en prueba' : 'Empresa activa';
