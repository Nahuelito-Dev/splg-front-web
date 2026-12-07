import { describe, expect, it } from 'vitest';
import { ApiError } from '../../services/api/errors';
import {
  EMAIL_ERROR_MESSAGE,
  emailActionErrorMessage,
  emailStatusLabel,
  isRetrying,
  nextAttemptText,
} from './emailOutboxRules';

const NOW = new Date('2026-12-01T12:00:00Z').getTime();
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

describe('emailOutboxRules', () => {
  it('pending con intentos es «Reintentando»; sin intentos, «En cola»', () => {
    expect(isRetrying({ status: 'pending', attempts: 2 })).toBe(true);
    expect(isRetrying({ status: 'pending', attempts: 0 })).toBe(false);
    expect(isRetrying({ status: 'failed', attempts: 8 })).toBe(false);
    expect(emailStatusLabel({ status: 'pending', attempts: 2 }).text).toBe('Reintentando');
    expect(emailStatusLabel({ status: 'pending', attempts: 0 }).text).toBe('En cola');
    expect(emailStatusLabel({ status: 'failed', attempts: 8 }).text).toBe('Falló');
    expect(emailStatusLabel({ status: 'discarded', attempts: 1 }).text).toBe('Descartado');
  });

  it('«próximo intento en…» a partir de nextAttemptAt', () => {
    expect(nextAttemptText(null, NOW)).toBeNull();
    expect(nextAttemptText(at(0), NOW)).toBe('próximo intento: en instantes');
    expect(nextAttemptText(at(5), NOW)).toBe('próximo intento en 5 min');
    expect(nextAttemptText(at(90), NOW)).toBe('próximo intento en 1 h 30 min');
    expect(nextAttemptText(at(120), NOW)).toBe('próximo intento en 2 h');
  });

  it.each(Object.keys(EMAIL_ERROR_MESSAGE))('el code %s tiene su mensaje', (code) => {
    expect(emailActionErrorMessage(new ApiError(409, ['crudo'], code))).toBe(EMAIL_ERROR_MESSAGE[code]);
  });

  it('EMAIL_EXPIRED dice que el cliente tiene que pedirlo de nuevo, y EMAIL_SENDING que se está enviando', () => {
    expect(EMAIL_ERROR_MESSAGE.EMAIL_EXPIRED).toMatch(/el cliente tiene que pedirlo de nuevo/);
    expect(EMAIL_ERROR_MESSAGE.EMAIL_SENDING).toMatch(/Se está enviando/);
  });

  it('un code desconocido muestra el mensaje del back', () => {
    expect(emailActionErrorMessage(new ApiError(500, ['Falló'], null))).toBe('Falló');
  });
});
