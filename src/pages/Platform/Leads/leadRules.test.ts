import { describe, expect, it } from 'vitest';
import type { LeadEvent } from '../../../services/api/leads';
import {
  canAssign,
  canConvert,
  canTransition,
  discardIssue,
  discardNoteIssue,
  eventDetail,
  eventTitle,
  payloadItems,
  utmItems,
} from './leadRules';

const event = (changes: Partial<LeadEvent>): LeadEvent => ({
  eventId: 'e',
  type: 'note',
  fromStatus: null,
  toStatus: null,
  note: null,
  payload: null,
  actor: null,
  createdAt: '2026-12-05T10:00:00.000Z',
  ...changes,
});
const names = { assignees: { u1: 'Ana' }, companyName: 'Gas Norte' };

describe('reglas de leads', () => {
  it('sólo permite avanzar, descartar y reabrir un descartado', () => {
    expect(canTransition('new', 'contacted')).toBe(true);
    expect(canTransition('contacted', 'new')).toBe(false);
    expect(canTransition('won', 'customer')).toBe(false);
    expect(canTransition('discarded', 'in_review')).toBe(true);
    expect(canTransition('discarded', 'contacted')).toBe(false);
  });
  it('exige motivo y explicación para otro', () => {
    expect(discardIssue('')).toBeTruthy();
    expect(discardIssue('duplicate')).toBeUndefined();
    expect(discardNoteIssue('other', '')).toBeTruthy();
    expect(discardNoteIssue('other', 'No es una distribuidora')).toBeUndefined();
  });
  it('sólo deja dar de alta la empresa desde un lead abierto', () => {
    expect(canConvert('new')).toBe(true);
    expect(canConvert('won')).toBe(true);
    expect(canConvert('customer')).toBe(false);
    expect(canConvert('discarded')).toBe(false);
  });
  it('un cliente o un descartado ya no se reasigna (el back responde 409)', () => {
    expect(canAssign('in_progress')).toBe(true);
    expect(canAssign('customer')).toBe(false);
    expect(canAssign('discarded')).toBe(false);
  });
  it.each<[Partial<LeadEvent>, string]>([
    [{ type: 'created', payload: { source: 'landing_form' } }, 'Creado desde el formulario'],
    [{ type: 'created', payload: { source: 'manual' } }, 'Cargado a mano'],
    [{ type: 'created' }, 'Lead creado'],
    [{ type: 'form_resubmitted' }, 'Volvió a escribir'],
    [{ type: 'whatsapp_in' }, 'Mensaje de WhatsApp'],
    [{ type: 'status_changed', fromStatus: 'new', toStatus: 'contacted' }, 'Cambio de estado: Nuevo → Contactado'],
    [{ type: 'assigned', payload: { from: null, to: 'u1' } }, 'Asignado a Ana'],
    [{ type: 'assigned', payload: { to: 'u9' } }, 'Asignado a un integrante que ya no está en el equipo'],
    [{ type: 'assigned', payload: { from: 'u1', to: null } }, 'Quedó sin responsable'],
    [{ type: 'note' }, 'Nota'],
    [{ type: 'converted' }, 'Convertido en cliente: Gas Norte'],
  ])('nombra en castellano el evento %j', (changes, title) => {
    expect(eventTitle(event(changes), names)).toBe(title);
  });
  it('detalla el motivo del descarte junto con la nota', () => {
    expect(eventDetail(event({ payload: { discardReason: 'other', discardNote: 'No vende gas' } }))).toBe(
      'Motivo: Otro · No vende gas',
    );
    expect(eventDetail(event({ note: 'Lo llamé' }))).toBe('Lo llamé');
    expect(eventDetail(event({}))).toBeNull();
  });
  it('arma «lo que mandó» con etiquetas, sin vacíos, sin la UTM ni ids internos', () => {
    expect(
      payloadItems({
        utm: { utmSource: 'google' },
        assignedTo: 'uuid',
        contactName: 'Ana',
        city: '',
        companyName: null,
        driversCount: 0,
        source: 'manual',
        rubro: ['gas', 'agua'],
      }),
    ).toEqual([
      { label: 'Nombre de contacto', value: 'Ana', wide: false },
      { label: 'Choferes', value: '0', wide: false },
      { label: 'Origen', value: 'Manual', wide: false },
      { label: 'rubro', value: 'gas, agua', wide: false },
    ]);
  });
  it('muestra la UTM con sus etiquetas y sin vacíos', () => {
    expect(utmItems({ referrer: 'https://google.com', utmSource: 'google', utmMedium: '' })).toEqual([
      { label: 'Origen', value: 'google' },
      { label: 'Referrer', value: 'https://google.com' },
    ]);
    expect(utmItems(null)).toEqual([]);
  });
});
