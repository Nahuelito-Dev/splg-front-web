import type { TechnicalSetting, TechnicalSettingException } from '../services/api/types';

export const technicalSetting = (over: Partial<TechnicalSetting> = {}): TechnicalSetting => ({
  key: 'scheduled_tasks.dispatchRetrySeconds',
  process: 'scheduled_tasks',
  processTitle: 'Tareas programadas',
  label: 'Cada cuánto se reintenta el despacho',
  unit: 's',
  min: 15,
  max: 300,
  step: 15,
  defaultValue: 60,
  globalValue: null,
  globalChange: null,
  exceptions: [],
  ...over,
});

export const settingException = (over: Partial<TechnicalSettingException> = {}): TechnicalSettingException => ({
  distributorId: 'c1',
  distributorName: 'Nahuel Gas',
  value: 30,
  reason: 'Hora pico',
  updatedAt: '2026-12-12T13:00:00.000Z',
  updatedByName: 'Ana',
  ...over,
});
