import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../services/api/errors';
import { canGenerateCheckout, chargeKindLabel, checkoutErrorMessage, CHECKOUT_ERROR_MESSAGE } from './paymentCheckout';

const CODES = [
  'ORDER_ALREADY_PAID',
  'ORDER_NOT_PAYABLE',
  'PAYMENT_IN_PROGRESS',
  'PAYMENT_NEEDS_REVIEW',
  'PAYMENT_DEADLINE_PASSED',
  'MERCADOPAGO_UNAVAILABLE',
  'PAYMENT_NOT_MERCADOPAGO',
  'ORDER_PAYMENT_HELD',
];

describe('paymentCheckout', () => {
  it('nombra lo que cobra cada enlace', () => {
    expect(chargeKindLabel('order')).toBe('Pedido');
    expect(chargeKindLabel('deposit')).toBe('Seña');
    expect(chargeKindLabel('balance')).toBe('Saldo');
    expect(chargeKindLabel(null)).toBeNull();
    expect(chargeKindLabel('otro')).toBeNull();
  });

  it('el pedido admite enlace sólo si es por Mercado Pago y no está cancelado ni pagado', () => {
    const base = { paymentMethodDetail: 'mercadopago', status: 'pending', paymentStatus: 'pending' } as const;
    expect(canGenerateCheckout(base)).toBe(true);
    expect(canGenerateCheckout({ ...base, paymentMethodDetail: 'cash' })).toBe(false);
    expect(canGenerateCheckout({ ...base, status: 'cancelled' })).toBe(false);
    expect(canGenerateCheckout({ ...base, paymentStatus: 'paid' })).toBe(false);
  });

  it.each(CODES)('el code %s tiene su mensaje en castellano', (code) => {
    expect(CHECKOUT_ERROR_MESSAGE[code]).toBeTruthy();
    expect(checkoutErrorMessage(new ApiError(409, ['texto del back'], code))).toBe(CHECKOUT_ERROR_MESSAGE[code]);
  });

  it('un code desconocido muestra el mensaje del back', () => {
    expect(checkoutErrorMessage(new ApiError(400, ['Algo raro'], 'OTRO'))).toBe('Algo raro');
  });
});
