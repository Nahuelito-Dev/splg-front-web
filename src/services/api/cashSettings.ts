import { env } from '../../config/env';
import { http } from './httpClient';
import { idempotencyHeaders } from './idempotency';
import type {
  CashCollectionSettings,
  OrderCashSettlement,
  PendingCollections,
  SettlePending,
  SettlePendingBody,
  UpdateCashCollectionSettingsBody,
} from './types';

const V3 = { baseURL: env.apiUrlV3 };

/** GET /v3/cash-settings: la caja a la que entra lo cobrado por Mercado Pago. */
export const getCashSettings = async (): Promise<CashCollectionSettings> => {
  const { data } = await http.get<CashCollectionSettings>('/cash-settings', V3);
  return data;
};

/** PATCH /v3/cash-settings: elige las cajas (`null` quita una; lo que no viene queda como está). */
export const updateCashSettings = async (
  body: UpdateCashCollectionSettingsBody,
  key: string,
): Promise<CashCollectionSettings> => {
  const { data } = await http.patch<CashCollectionSettings>('/cash-settings', body, {
    ...V3,
    headers: idempotencyHeaders(key),
  });
  return data;
};

/** GET /v3/cash-settings/pending: los cobros confirmados desde `from` que todavía no entraron a una caja. */
export const getPendingCollections = async (from: string): Promise<PendingCollections> => {
  const { data } = await http.get<PendingCollections>('/cash-settings/pending', { ...V3, params: { from } });
  return data;
};

/** POST /v3/cash-settings/settle-pending: asienta esos cobros en las cajas configuradas; repetirlo no duplica. */
export const settlePendingCollections = async (body: SettlePendingBody, key: string): Promise<SettlePending> => {
  const { data } = await http.post<SettlePending>('/cash-settings/settle-pending', body, {
    ...V3,
    headers: idempotencyHeaders(key),
  });
  return data;
};

/** GET /v3/orders/:orderId/cash-settlement: a qué caja entró lo cobrado del pedido por Mercado Pago (o, en un pedido viejo, por transferencia). */
export const getOrderCashSettlement = async (orderId: string): Promise<OrderCashSettlement> => {
  const { data } = await http.get<OrderCashSettlement>(`/orders/${orderId}/cash-settlement`, V3);
  return data;
};
