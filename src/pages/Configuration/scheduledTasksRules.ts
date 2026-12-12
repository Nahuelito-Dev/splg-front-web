import { z } from 'zod';
import type {
  EmpresaScheduledTasksBody,
  PlatformScheduledTasksBody,
  ScheduledTasksConfig,
} from '../../services/api/types';

/** Las cuatro frecuencias: las fija la plataforma (la empresa sólo las ve). */
export type IntervalField = keyof PlatformScheduledTasksBody;

export const FLEET_ALERT_HOUR_MAX = 23;

export interface TaskDefinition {
  field: IntervalField;
  label: string;
  help: string;
}

/** Lo que la empresa lee de cada tarea (CU-173). */
export const TASKS: TaskDefinition[] = [
  {
    field: 'dispatchRetrySeconds',
    label: 'Reintentos del despacho',
    help: 'Cada cuánto se reintenta ofrecer los pedidos con oferta vencida o sin chofer. Como máximo 5 minutos.',
  },
  {
    field: 'reservationActivationSeconds',
    label: 'Activación de reservas',
    help: 'Cada cuánto se activan las reservas cuya seña ya se pagó.',
  },
  {
    field: 'unpaidReservationExpirySeconds',
    label: 'Vencimiento de reservas sin seña',
    help: 'Cada cuánto se dan de baja las reservas que no pagaron la seña.',
  },
  {
    field: 'unpaidMercadoPagoExpirySeconds',
    label: 'Vencimiento de pedidos sin pagar (MercadoPago)',
    help: 'Cada cuánto se cancelan los pedidos de MercadoPago que quedaron sin pagar.',
  },
];

export type Unit = 'seconds' | 'minutes' | 'hours';
export const UNIT_SECONDS: Record<Unit, number> = { seconds: 1, minutes: 60, hours: 3600 };
export const UNIT_LABELS: Record<Unit, string> = { seconds: 'segundos', minutes: 'minutos', hours: 'horas' };

/** La unidad más grande en la que el intervalo da un entero (900 s → 15 minutos). */
export const bestUnit = (seconds: number): Unit =>
  seconds > 0 && seconds % 3600 === 0 ? 'hours' : seconds > 0 && seconds % 60 === 0 ? 'minutes' : 'seconds';

const plural = (n: number, singular: string, pluralForm: string) => `${n} ${n === 1 ? singular : pluralForm}`;

/** «15 segundos», «5 minutos», «1 hora»; lo que no da entero se parte («1 h 30 min»). */
export const formatInterval = (seconds: number): string => {
  if (seconds % 3600 === 0) return plural(seconds / 3600, 'hora', 'horas');
  if (seconds % 60 === 0) {
    const hours = Math.floor(seconds / 3600);
    const minutes = (seconds % 3600) / 60;
    return hours > 0 ? `${hours} h ${minutes} min` : plural(minutes, 'minuto', 'minutos');
  }
  return plural(seconds, 'segundo', 'segundos');
};

export const validateFleetAlertHour = (hour: number): string | undefined =>
  Number.isInteger(hour) && hour >= 0 && hour <= FLEET_ALERT_HOUR_MAX ? undefined : 'Ingresá una hora entre 0 y 23';

/** Lo que tipea el admin de la empresa: sólo la hora del aviso de flota. */
export interface FleetAlertHourFormValues {
  hour: string;
}

export const fleetAlertHourSchema = z.object({ hour: z.string() }).superRefine((values, ctx) => {
  const hour = values.hour.trim() === '' ? Number.NaN : Number(values.hour);
  const message = validateFleetAlertHour(hour);
  if (message) ctx.addIssue({ code: 'custom', message, path: ['hour'] });
});

export const toFleetAlertHourValues = (config: Pick<ScheduledTasksConfig, 'fleetAlertHour'>) => ({
  hour: String(config.fleetAlertHour),
});

/** El cuerpo del PUT v2 de la empresa: sólo la hora (las frecuencias las conserva el back). */
export const toFleetAlertHourBody = ({ hour }: FleetAlertHourFormValues): Required<EmpresaScheduledTasksBody> => ({
  fleetAlertHour: Number(hour),
});
