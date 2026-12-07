import { toApiError } from '../../services/api/errors';
import type { EmailOutboxItem } from '../../services/api/types';
import { EMAIL_OUTBOX_STATUS, type Label } from '../../utils/statusLabels';

/** Permiso para reenviar y descartar (`POST /v3/email-outbox/:id/resend|discard`). Ver la cola pide `auditoria.ver`. */
export const RESEND_PERMISO = 'avisos.reenviar';

/** Un correo `pending` con intentos hechos se está reintentando; sin intentos todavía está en cola. */
export const isRetrying = (item: Pick<EmailOutboxItem, 'status' | 'attempts'>): boolean =>
  item.status === 'pending' && item.attempts > 0;

export const emailStatusLabel = (item: Pick<EmailOutboxItem, 'status' | 'attempts'>): Label =>
  isRetrying(item) ? { text: 'Reintentando', tone: 'warn' } : EMAIL_OUTBOX_STATUS[item.status];

/** «próximo intento en 5 min»: lo que falta hasta `nextAttemptAt` respecto de `now`. */
export const nextAttemptText = (nextAttemptAt: string | null | undefined, now: number): string | null => {
  if (!nextAttemptAt) return null;
  const diff = new Date(nextAttemptAt).getTime() - now;
  if (Number.isNaN(diff)) return null;
  if (diff <= 30_000) return 'próximo intento: en instantes';
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return 'próximo intento en menos de 1 min';
  if (minutes < 60) return `próximo intento en ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `próximo intento en ${hours} h${rest ? ` ${rest} min` : ''}`;
};

/** Cada `code` de reenviar o descartar, en castellano. */
export const EMAIL_ERROR_MESSAGE: Record<string, string> = {
  EMAIL_NOT_RESENDABLE: 'Este correo ya no se puede reenviar (es muy viejo o su tipo no se reenvía).',
  EMAIL_EXPIRED: 'El correo venció: el cliente tiene que pedirlo de nuevo.',
  EMAIL_RESEND_COOLDOWN: 'Se reenvió hace muy poco. Esperá unos minutos antes de reenviarlo otra vez.',
  EMAIL_ALREADY_SENT: 'El correo ya salió: no hace falta reenviarlo.',
  EMAIL_RECIPIENT_CHANGED: 'El destinatario cambió o ya no está activo: el correo no se reenvía a esa dirección.',
  EMAIL_SENDING: 'Se está enviando en este momento. Probá de nuevo en unos minutos.',
  EMAIL_OUTBOX_NOT_FOUND: 'No se encontró el correo: puede ser de otra distribuidora.',
};

export const emailActionErrorMessage = (error: unknown): string => {
  const api = toApiError(error);
  return (api.code && EMAIL_ERROR_MESSAGE[api.code]) || api.messages.join('. ') || 'No se pudo completar la acción';
};

/** Tipos de correo del catálogo del back (`catalogo-de-correos.ts`), para el filtro. */
export const EMAIL_TYPE_OPTIONS = [
  { value: 'PASSWORD_RESET', label: 'Recuperación de contraseña' },
  { value: 'EMAIL_VERIFICATION', label: 'Verificación de correo' },
  { value: 'WELCOME', label: 'Bienvenida' },
  { value: 'EMAIL_CHANGE_NOTIFICATION', label: 'Aviso de cambio de correo' },
  { value: 'ADMIN_NOTIFICATION', label: 'Aviso al administrador' },
  { value: 'SUPPORT_NOTICE', label: 'Aviso al soporte de la plataforma' },
  { value: 'REVISIT_NOTICE', label: 'Aviso de nueva visita' },
  { value: 'ATTENDANCE_OPEN', label: 'Jornada abierta sin cerrar' },
  { value: 'DRIVER_SETTLEMENT_PENDING', label: 'Rendiciones de choferes pendientes' },
  { value: 'FLEET_ALERT', label: 'Vencimientos de la flota' },
  { value: 'MAINTENANCE_PROPOSAL', label: 'Propuesta de mantenimiento' },
  { value: 'MAINTENANCE_CONFIRMED', label: 'Mantenimiento confirmado' },
  { value: 'STOCK_ALERT', label: 'Alerta de stock' },
  { value: 'FLEET_EXPENSE', label: 'Gasto de la flota' },
];
