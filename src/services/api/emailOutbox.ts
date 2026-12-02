import { env } from '../../config/env';
import { http } from './httpClient';
import type { DescarteDeCorreo, EmailOutboxDetail, EmailOutboxPage, ReenvioDeCorreo } from './types';

const V3 = { baseURL: env.apiUrlV3 };

export type EmailOutboxStatus = EmailOutboxPage['data'][number]['status'];

export interface EmailOutboxFilters {
  status?: EmailOutboxStatus;
  type?: string;
  /** YYYY-MM-DD */
  from?: string;
  /** YYYY-MM-DD */
  to?: string;
  term?: string;
  limit: number;
  offset: number;
}

/** GET /v3/email-outbox: los correos de la cola, del más nuevo al más viejo. Nunca trae el HTML ni el correo completo. */
export const listEmailOutbox = async (filters: EmailOutboxFilters): Promise<EmailOutboxPage> => {
  const { data } = await http.get<EmailOutboxPage>('/email-outbox', { ...V3, params: filters });
  return data;
};

/** GET /v3/email-outbox/:id: el detalle con la historia de intentos y los avisos que lo cerraron. */
export const getEmailOutbox = async (id: string): Promise<EmailOutboxDetail> => {
  const { data } = await http.get<EmailOutboxDetail>(`/email-outbox/${encodeURIComponent(id)}`, V3);
  return data;
};

/** POST /v3/email-outbox/:id/resend: lo vuelve a poner en cola (202). Pide `avisos.reenviar`. */
export const resendEmail = async (id: string): Promise<ReenvioDeCorreo> => {
  const { data } = await http.post<ReenvioDeCorreo>(`/email-outbox/${encodeURIComponent(id)}/resend`, undefined, V3);
  return data;
};

/** POST /v3/email-outbox/:id/discard: lo cierra como descartado, con un motivo opcional. Pide `avisos.reenviar`. */
export const discardEmail = async (id: string, reason?: string): Promise<DescarteDeCorreo> => {
  const { data } = await http.post<DescarteDeCorreo>(
    `/email-outbox/${encodeURIComponent(id)}/discard`,
    reason ? { reason } : {},
    V3,
  );
  return data;
};
