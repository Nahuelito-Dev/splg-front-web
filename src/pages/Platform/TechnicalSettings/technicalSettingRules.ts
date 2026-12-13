import { z } from 'zod';
import type { SetTechnicalSettingBody, TechnicalSetting } from '../../../services/api/types';
import {
  UNIT_LABELS,
  UNIT_SECONDS,
  bestUnit,
  formatInterval,
  type Unit,
} from '../../Configuration/scheduledTasksRules';

export const REASON_MIN = 5;
export const REASON_MAX = 500;

/** Segundos que vale una unidad de la API; sin valor, el ajuste no es un tiempo (metros, cantidad). */
const SECONDS_PER_UNIT: Record<string, number> = { s: 1, min: 60 };

export const isInterval = (setting: Pick<TechnicalSetting, 'unit'>): boolean => setting.unit in SECONDS_PER_UNIT;

/** «5 minutos», «300 m», «20»: el valor de la API como se lee. */
export const formatValue = (setting: Pick<TechnicalSetting, 'unit'>, value: number): string => {
  const seconds = SECONDS_PER_UNIT[setting.unit];
  if (seconds) return formatInterval(value * seconds);
  const amount = value.toLocaleString('es-AR');
  return setting.unit ? `${amount} ${setting.unit}` : amount;
};

/** «Entre 15 segundos y 5 minutos, de a 15 segundos.» */
export const rangeHint = (setting: TechnicalSetting): string => {
  const range = `Entre ${formatValue(setting, setting.min)} y ${formatValue(setting, setting.max)}`;
  return setting.step > 1 ? `${range}, de a ${formatValue(setting, setting.step)}.` : `${range}.`;
};

/** El valor que rige en las empresas sin uno propio. */
export const generalValue = (setting: TechnicalSetting): number => setting.globalValue ?? setting.defaultValue;

/** Las unidades en las que se puede escribir un tiempo: de la de la API para arriba. */
export const unitOptions = (setting: Pick<TechnicalSetting, 'unit'>) =>
  (Object.keys(UNIT_LABELS) as Unit[])
    .filter((unit) => UNIT_SECONDS[unit] >= (SECONDS_PER_UNIT[setting.unit] ?? 1))
    .map((unit) => ({ value: unit, label: UNIT_LABELS[unit] }));

export interface SettingInput {
  companyId: string;
  amount: string;
  unit: Unit;
  reason: string;
}

/** Lo tipeado en la unidad de la API; `NaN` si está vacío. */
export const toValue = (setting: Pick<TechnicalSetting, 'unit'>, { amount, unit }: SettingInput): number => {
  if (amount.trim() === '') return Number.NaN;
  const seconds = SECONDS_PER_UNIT[setting.unit];
  return seconds ? (Number(amount) * UNIT_SECONDS[unit]) / seconds : Number(amount);
};

export const toInput = (setting: Pick<TechnicalSetting, 'unit'>, value: number): SettingInput => {
  const seconds = SECONDS_PER_UNIT[setting.unit];
  const unit = seconds ? bestUnit(value * seconds) : 'seconds';
  return {
    companyId: '',
    amount: String(seconds ? (value * seconds) / UNIT_SECONDS[unit] : value),
    unit,
    reason: '',
  };
};

export const validateValue = (setting: TechnicalSetting, value: number): string | undefined => {
  if (!Number.isInteger(value)) {
    return isInterval(setting) ? rangeHint(setting) : 'Ingresá un número entero';
  }
  if (value < setting.min) return `No puede ser menos de ${formatValue(setting, setting.min)}`;
  if (value > setting.max) return `No puede superar ${formatValue(setting, setting.max)}`;
  if (value % setting.step !== 0) return `Tiene que ser múltiplo de ${formatValue(setting, setting.step)}`;
  return undefined;
};

/** Las reglas son las del back (rango, paso y motivo); `clear` quita el valor y no lo pide. */
export const settingSchema = (
  setting: TechnicalSetting,
  { clear, pickCompany }: { clear: boolean; pickCompany: boolean },
) =>
  z
    .object({
      companyId: z.string(),
      amount: z.string(),
      unit: z.enum(['seconds', 'minutes', 'hours']),
      reason: z
        .string()
        .trim()
        .min(REASON_MIN, `El motivo tiene que tener al menos ${REASON_MIN} caracteres`)
        .max(REASON_MAX, `El motivo no puede tener más de ${REASON_MAX} caracteres`),
    })
    .superRefine((values, ctx) => {
      if (pickCompany && !values.companyId) {
        ctx.addIssue({ code: 'custom', message: 'Elegí una empresa', path: ['companyId'] });
      }
      const message = clear ? undefined : validateValue(setting, toValue(setting, values));
      if (message) ctx.addIssue({ code: 'custom', message, path: ['amount'] });
    });

export const toBody = (setting: TechnicalSetting, values: SettingInput, clear: boolean): SetTechnicalSettingBody => ({
  value: clear ? null : toValue(setting, values),
  reason: values.reason,
});

export interface SettingGroup {
  process: string;
  title: string;
  settings: TechnicalSetting[];
}

/** Los ajustes juntos por proceso, en el orden de la API. */
export const groupByProcess = (settings: TechnicalSetting[]): SettingGroup[] => {
  const groups = new Map<string, SettingGroup>();
  for (const setting of settings) {
    const group = groups.get(setting.process) ?? {
      process: setting.process,
      title: setting.processTitle,
      settings: [],
    };
    group.settings.push(setting);
    groups.set(setting.process, group);
  }
  return [...groups.values()];
};
