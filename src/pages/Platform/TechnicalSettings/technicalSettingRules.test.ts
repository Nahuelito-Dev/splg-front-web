import { describe, expect, it } from 'vitest';
import { technicalSetting } from '../../../test/technicalSettingFixtures';
import {
  formatValue,
  groupByProcess,
  rangeHint,
  settingSchema,
  toBody,
  toInput,
  toValue,
  unitOptions,
  validateValue,
} from './technicalSettingRules';

const retry = technicalSetting();
const reader = technicalSetting({ unit: 'min', min: 5, max: 1440, step: 1, defaultValue: 15 });
const meters = technicalSetting({ unit: 'm', min: 50, max: 5000, step: 1, defaultValue: 300 });
const amount = technicalSetting({ unit: '', min: 1, max: 100, step: 1, defaultValue: 20 });

describe('cómo se lee un valor', () => {
  it.each([
    [retry, 60, '1 minuto'],
    [reader, 1440, '24 horas'],
    [meters, 1500, '1.500 m'],
    [amount, 20, '20'],
  ])('%#', (setting, value, text) => expect(formatValue(setting, value)).toBe(text));

  it('el rango dice el paso sólo si lo hay', () => {
    expect(rangeHint(retry)).toBe('Entre 15 segundos y 5 minutos, de a 15 segundos.');
    expect(rangeHint(amount)).toBe('Entre 1 y 100.');
  });
});

describe('ida y vuelta entre la API y lo tipeado', () => {
  it.each([
    [retry, 300, { amount: '5', unit: 'minutes' }],
    [reader, 120, { amount: '2', unit: 'hours' }],
    [reader, 45, { amount: '45', unit: 'minutes' }],
    [meters, 300, { amount: '300' }],
  ])('%#', (setting, value, input) => {
    expect(toInput(setting, value)).toMatchObject(input);
    expect(toValue(setting, toInput(setting, value))).toBe(value);
  });

  it('lo que la API mide en minutos no ofrece segundos', () => {
    expect(unitOptions(reader).map((o) => o.value)).toEqual(['minutes', 'hours']);
    expect(unitOptions(retry)).toHaveLength(3);
  });
});

describe('validación', () => {
  it.each([
    [Number.NaN, /Entre 15 segundos/],
    [22.5, /Entre 15 segundos/],
    [0, /menos de 15 segundos/],
    [315, /superar 5 minutos/],
    [20, /múltiplo de 15 segundos/],
  ])('%s se rechaza', (value, message) => expect(validateValue(retry, value)).toMatch(message));

  it('los extremos y el paso se aceptan', () => {
    for (const value of [15, 30, 300]) expect(validateValue(retry, value)).toBeUndefined();
    expect(validateValue(amount, Number.NaN)).toBe('Ingresá un número entero');
  });

  const values = { companyId: '', amount: '30', unit: 'seconds' as const, reason: 'Hora pico' };
  const paths = (over: object, options = { clear: false, pickCompany: false }) => {
    const result = settingSchema(retry, options).safeParse({ ...values, ...over });
    return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
  };

  it('el motivo se cuenta sin los espacios de las puntas', () => {
    expect(paths({})).toEqual([]);
    expect(paths({ reason: '  abcd  ' })).toContain('reason');
    expect(paths({ reason: 'a'.repeat(501) })).toContain('reason');
  });

  it('la empresa se pide sólo al agregar un valor propio', () => {
    expect(paths({}, { clear: false, pickCompany: true })).toEqual(['companyId']);
  });

  it('al quitar no se valida el valor, pero sí el motivo', () => {
    expect(paths({ amount: '' }, { clear: true, pickCompany: false })).toEqual([]);
    expect(paths({ amount: '', reason: '' }, { clear: true, pickCompany: false })).toEqual(['reason']);
  });

  it('el cuerpo lleva el valor en la unidad de la API, o null al quitar', () => {
    expect(toBody(retry, { ...values, amount: '2', unit: 'minutes' }, false)).toEqual({
      value: 120,
      reason: 'Hora pico',
    });
    expect(toBody(retry, values, true)).toEqual({ value: null, reason: 'Hora pico' });
  });
});

it('agrupa por proceso en el orden de la API', () => {
  const other = technicalSetting({ key: 'b.x', process: 'b', processTitle: 'B' });
  const groups = groupByProcess([retry, other, { ...retry, key: 'scheduled_tasks.y' }]);
  expect(groups.map((g) => [g.title, g.settings.length])).toEqual([
    ['Tareas programadas', 2],
    ['B', 1],
  ]);
});
