import { env } from '../../config/env';
import { http } from './httpClient';
import type { AdminNotificationListV3, AdminNotificationV3, ReadAll, UnreadCountV3 } from './types';

/** El tema de un aviso (`category`). */
export type NotificationCategory = AdminNotificationV3['category'];

export interface AdminNotificationsParams {
  /** `true`: sólo las sin leer; sin valor: todas. */
  unread?: boolean;
  /** Sólo los de ese tema; sin valor, todos. */
  category?: NotificationCategory;
  limit: number;
  offset: number;
}

/** GET /v3/admin-notifications: la bandeja del admin, las más nuevas primero (`readAt` es la lectura de quien pregunta). */
export const listAdminNotifications = async (params: AdminNotificationsParams): Promise<AdminNotificationListV3> => {
  const { data } = await http.get<AdminNotificationListV3>('/admin-notifications', {
    baseURL: env.apiUrlV3,
    params: {
      unread: params.unread || undefined,
      category: params.category,
      limit: params.limit,
      offset: params.offset,
    },
  });
  return data;
};

/** GET /v3/admin-notifications/unread-count: cuántos avisos no leyó quien pregunta, en total y por tema. */
export const getAdminUnreadCount = async (): Promise<UnreadCountV3> => {
  const { data } = await http.get<UnreadCountV3>('/admin-notifications/unread-count', { baseURL: env.apiUrlV3 });
  return data;
};

/** PATCH /v3/admin-notifications/:id/read: marca un aviso como leído. */
export const markAdminNotificationRead = async (id: string): Promise<AdminNotificationV3> => {
  const { data } = await http.patch<AdminNotificationV3>(
    `/admin-notifications/${id}/read`,
    {},
    { baseURL: env.apiUrlV3 },
  );
  return data;
};

/** PATCH /v3/admin-notifications/read-all: marca como leídos todos los avisos, o sólo los de un tema. */
export const markAllAdminNotificationsRead = async (category?: NotificationCategory): Promise<ReadAll> => {
  const { data } = await http.patch<ReadAll>(
    '/admin-notifications/read-all',
    {},
    { baseURL: env.apiUrlV3, params: { category } },
  );
  return data;
};
