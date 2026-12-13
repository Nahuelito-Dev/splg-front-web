import { describe, expect, it } from 'vitest';
import {
  bestUnit,
  formatInterval,
  fleetAlertHourSchema,
  toFleetAlertHourBody,
  toFleetAlertHourValues,
  validateFleetAlertHour,
} from './scheduledTasksRules';

describe('formatInterval', () => {
  it.each([
    [15, '15 segundos'],
    [1, '1 segundo'],
    [300, '5 minutos'],
    [60, '1 minuto'],
    [3600, '1 hora'],
    [7200, '2 horas'],
    [5400, '1 h 30 min'],
    [86400, '24 horas'],
  ])('%i s se muestra como %s', (seconds, text) => {
    expect(formatInterval(seconds)).toBe(text);
  });
});

describe('unidades', () => {
  it('elige la unidad más grande que da un entero', () => {
    expect(bestUnit(15)).toBe('seconds');
    expect(bestUnit(300)).toBe('minutes');
    expect(bestUnit(3600)).toBe('hours');
    expect(bestUnit(5400)).toBe('minutes');
  });
});

describe('validateFleetAlertHour', () => {
  it('de 0 a 23', () => {
    expect(validateFleetAlertHour(0)).toBeUndefined();
    expect(validateFleetAlertHour(23)).toBeUndefined();
    expect(validateFleetAlertHour(24)).toMatch(/0 y 23/);
    expect(validateFleetAlertHour(-1)).toMatch(/0 y 23/);
    expect(validateFleetAlertHour(7.5)).toMatch(/0 y 23/);
    expect(validateFleetAlertHour(Number.NaN)).toMatch(/0 y 23/);
  });
});

describe('fleetAlertHourSchema (empresa)', () => {
  it('ida y vuelta: el cuerpo lleva sólo la hora', () => {
    const values = toFleetAlertHourValues({ fleetAlertHour: 8 });
    expect(values).toEqual({ hour: '8' });
    expect(toFleetAlertHourBody(values)).toEqual({ fleetAlertHour: 8 });
  });

  it('la hora inválida o vacía va a su campo', () => {
    for (const hour of ['24', '', '7.5']) {
      const bad = fleetAlertHourSchema.safeParse({ hour });
      expect(bad.success ? '' : bad.error.issues[0]?.path.join('.')).toBe('hour');
    }
  });
});
