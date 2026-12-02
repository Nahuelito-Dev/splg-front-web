import { toApiError } from '../../../services/api/errors';
import type { Order, OrderPaymentCheckout } from '../../../services/api/types';

/** Permiso que pide `POST /v3/orders/:id/payment/checkout`. */
export const CHECKOUT_PERMISO = 'pedidos.gestionar';

type ChargeKind = OrderPaymentCheckout['chargeKind'];

/** Qué cobra un enlace o un intento de pago: el pedido completo, la seña de una reserva o su saldo. */
export const CHARGE_KIND_LABEL: Record<ChargeKind, string> = {
  order: 'Pedido',
  deposit: 'Seña',
  balance: 'Saldo',
};

export const chargeKindLabel = (kind: string | null | undefined): string | null =>
  kind && kind in CHARGE_KIND_LABEL ? CHARGE_KIND_LABEL[kind as ChargeKind] : null;

/**
 * El enlace sólo se ofrece para un pedido por Mercado Pago que sigue vivo: ni cancelado ni pagado. El saldo de una
 * reserva con la seña paga entra acá (el pedido todavía no está pagado).
 */
export const canGenerateCheckout = (order: Pick<Order, 'paymentMethodDetail' | 'status' | 'paymentStatus'>): boolean =>
  order.paymentMethodDetail === 'mercadopago' && order.status !== 'cancelled' && order.paymentStatus !== 'paid';

/** Cada `code` del checkout, en castellano y diciendo qué hacer. */
export const CHECKOUT_ERROR_MESSAGE: Record<string, string> = {
  ORDER_ALREADY_PAID: 'El pedido ya está pagado: no hay nada que cobrar.',
  ORDER_NOT_PAYABLE: 'El pedido no se puede cobrar en este estado (por ejemplo, está cancelado).',
  PAYMENT_IN_PROGRESS:
    'Hay un pago en curso en Mercado Pago. Esperá a que se acredite o se rechace antes de pedir otro enlace.',
  PAYMENT_NEEDS_REVIEW: 'Un pago de este pedido necesita revisión. Revisalo antes de generar otro enlace.',
  PAYMENT_DEADLINE_PASSED: 'Se venció el plazo para pagar: ya no se puede generar un enlace.',
  MERCADOPAGO_UNAVAILABLE: 'Mercado Pago no responde en este momento. Probá de nuevo en unos minutos.',
  PAYMENT_NOT_MERCADOPAGO: 'El pedido no es por Mercado Pago: no tiene enlace de pago.',
  ORDER_PAYMENT_HELD: 'El pago del pedido está retenido por una alerta de fraude. Liberalo antes de cobrar.',
};

/** El mensaje de un error del checkout: el del `code` si lo conocemos, si no el que mandó el back. */
export const checkoutErrorMessage = (error: unknown): string => {
  const api = toApiError(error);
  return (
    (api.code && CHECKOUT_ERROR_MESSAGE[api.code]) || api.messages.join('. ') || 'No se pudo generar el enlace de pago'
  );
};
