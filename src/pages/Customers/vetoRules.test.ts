import { describe, expect, it } from 'vitest';
import type { VetoDeCliente } from '../../services/api/types';
import { VETO_REASON_MAX, currentVeto, vetoReasonError, vetoTimeline } from './vetoRules';

const veto = (over: Partial<VetoDeCliente>): VetoDeCliente => ({
  vetoId: 'v-1',
  userId: 'u-1',
  distributorId: 'd-1',
  reason: 'Motivo',
  vetoedByUserId: 'a-1',
  vetoedAt: '2026-11-01T10:00:00Z',
  liftedAt: null,
  liftedByUserId: null,
  ...over,
});

describe('motivo del veto', () => {
  it('acepta hasta 500 caracteres, como el back, y rechaza más', () => {
    expect(vetoReasonError('a'.repeat(VETO_REASON_MAX))).toBeUndefined();
    expect(vetoReasonError('a'.repeat(VETO_REASON_MAX + 1))).toMatch(/hasta 500/);
  });

  it('no cuenta los espacios de los bordes', () => {
    expect(vetoReasonError(`  ${'a'.repeat(VETO_REASON_MAX)}  `)).toBeUndefined();
  });
});

describe('veto vigente de la ficha', () => {
  it('es el veto sólo si el cliente está vetado', () => {
    const current = veto({});
    expect(currentVeto({ vetoed: true, veto: current })).toBe(current);
    expect(currentVeto({ vetoed: false, veto: null })).toBeNull();
    expect(currentVeto({})).toBeNull();
  });
});

describe('historia de vetos', () => {
  it('un veto vigente es un hito actual con su motivo', () => {
    expect(vetoTimeline([veto({})])).toEqual([
      { id: 'v-1', kind: 'vetoed', at: '2026-11-01T10:00:00Z', actorId: 'a-1', reason: 'Motivo', current: true },
    ]);
  });

  it('un veto levantado da dos hitos, el más nuevo primero, con quién lo levantó', () => {
    const entries = vetoTimeline([
      veto({ liftedAt: '2026-11-05T10:00:00Z', liftedByUserId: 'a-2' }),
      veto({
        vetoId: 'v-0',
        vetoedAt: '2026-10-01T10:00:00Z',
        liftedAt: '2026-10-02T10:00:00Z',
        liftedByUserId: 'a-1',
      }),
    ]);
    expect(entries.map((e) => [e.kind, e.at, e.actorId, e.current])).toEqual([
      ['lifted', '2026-11-05T10:00:00Z', 'a-2', false],
      ['vetoed', '2026-11-01T10:00:00Z', 'a-1', false],
      ['lifted', '2026-10-02T10:00:00Z', 'a-1', false],
      ['vetoed', '2026-10-01T10:00:00Z', 'a-1', false],
    ]);
  });
});
