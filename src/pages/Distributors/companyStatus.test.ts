import { describe, expect, it } from 'vitest';
import { companyItem } from '../../test/platformFixtures';
import { stateOf, statusActionsOf, validateStatusReason } from './companyStatus';

const labels = (over: Parameters<typeof companyItem>[0]) => statusActionsOf(companyItem(over)).map((a) => a.label);

describe('estado de la empresa', () => {
  it('el estado real es el de la suscripción; sin él, el reflejo `status`', () => {
    expect(stateOf({ status: 'active', subscriptionStatus: 'trial' })).toBe('trial');
    expect(stateOf({ status: 'suspended' })).toBe('suspended');
    expect(stateOf({ status: 'active', subscriptionStatus: null })).toBe('active');
  });

  it('las transiciones válidas del back, según el estado actual', () => {
    expect(labels({ subscriptionStatus: 'active' })).toEqual(['Pasar a prueba', 'Suspender']);
    expect(labels({ subscriptionStatus: 'trial' })).toEqual(['Pasar a activa', 'Suspender']);
    expect(labels({ status: 'suspended', subscriptionStatus: 'suspended' })).toEqual(['Reactivar', 'Pasar a prueba']);
  });

  it('sólo «Suspender» es peligrosa; cada acción apunta a su estado', () => {
    const actions = statusActionsOf(companyItem({ subscriptionStatus: 'active' }));
    expect(actions.map((a) => [a.target, a.danger])).toEqual([
      ['trial', false],
      ['suspended', true],
    ]);
  });

  it('la empresa propia no se suspende, pero se pasa a prueba o se reactiva', () => {
    expect(labels({ ownedByPlatform: true, subscriptionStatus: 'active' })).toEqual(['Pasar a prueba']);
    expect(labels({ ownedByPlatform: true, status: 'suspended', subscriptionStatus: 'suspended' })).toEqual([
      'Reactivar',
      'Pasar a prueba',
    ]);
  });

  it('los estados de facturación no se cambian desde el panel', () => {
    for (const subscriptionStatus of ['past_due', 'restricted', 'cancelled'] as const) {
      expect(labels({ subscriptionStatus })).toEqual([]);
    }
  });
});

describe('motivo del cambio de estado (misma regla que el back: 5 a 500, sin espacios de las puntas)', () => {
  it('rechaza vacío, 4 útiles y 501', () => {
    expect(validateStatusReason('')).toMatch(/al menos 5/);
    expect(validateStatusReason('  abcd  ')).toMatch(/al menos 5/);
    expect(validateStatusReason('a'.repeat(501))).toMatch(/hasta 500/);
  });

  it('acepta los bordes de 5 y de 500, aun con espacios alrededor', () => {
    expect(validateStatusReason('abcde')).toBeUndefined();
    expect(validateStatusReason(`  ${'a'.repeat(500)}  `)).toBeUndefined();
  });
});
