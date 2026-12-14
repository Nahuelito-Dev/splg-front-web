import { describe, expect, it } from 'vitest';
import { operationLabel } from './integrationRules';

describe('nombre de una operación', () => {
  it('se dice en castellano para quien opera', () => {
    expect(operationLabel('payment_get')).toBe('Consultar un pago');
    expect(operationLabel('webhook_in')).toBe('Aviso recibido');
    expect(operationLabel('table')).toBe('Calcular distancias');
  });

  it('una operación que el panel todavía no conoce sale con su código', () => {
    expect(operationLabel('nueva_operacion')).toBe('nueva_operacion');
  });
});
