import type { LeadDiscardReason, LeadEvent, LeadSource, LeadStatus } from '../../../services/api/leads';

export const STATUS_LABEL: Record<LeadStatus, string> = {
  new: 'Nuevo',
  in_review: 'En revisión',
  contacted: 'Contactado',
  in_progress: 'En progreso',
  won: 'Ganado',
  customer: 'Cliente',
  discarded: 'Descartado',
};
export const SOURCE_LABEL = { landing_form: 'Formulario web', whatsapp: 'WhatsApp', manual: 'Manual' } as const;
export const DISCARD_LABEL: Record<LeadDiscardReason, string> = {
  not_interested: 'No le interesa',
  no_budget: 'Sin presupuesto',
  duplicate: 'Duplicado',
  unreachable: 'No responde',
  out_of_scope: 'Fuera de alcance',
  other: 'Otro',
};
export const STATUSES: LeadStatus[] = ['new', 'in_review', 'contacted', 'in_progress', 'won', 'customer', 'discarded'];
export const canTransition = (from: LeadStatus, to: LeadStatus) => {
  if (to === 'customer') return false;
  if (from === 'discarded') return to === 'in_review';
  if (from === 'customer') return false;
  if (to === 'discarded') return true;
  return STATUSES.indexOf(to) > STATUSES.indexOf(from);
};
export const discardIssue = (reason: LeadDiscardReason | '') => (!reason ? 'Elegí el motivo del descarte' : undefined);
export const discardNoteIssue = (reason: LeadDiscardReason | '', note: string) =>
  reason === 'other' && !note.trim() ? 'Explicá el motivo del descarte' : undefined;

/** Los estados desde los que el back deja dar de alta la empresa (`decidirConversionPorAlta`). */
export const canConvert = (status: LeadStatus) => status !== 'customer' && status !== 'discarded';
/** Como en el back (`estaAbierto`): un cliente o un descartado ya no se reasigna. Las notas sí se agregan siempre. */
export const canAssign = (status: LeadStatus) => status !== 'customer' && status !== 'discarded';

const CREATED_TITLE: Record<LeadSource, string> = {
  landing_form: 'Creado desde el formulario',
  whatsapp: 'Creado desde WhatsApp',
  manual: 'Cargado a mano',
};

const statusName = (status: LeadStatus | null) => (status ? STATUS_LABEL[status] : '—');

interface EventNames {
  /** Nombre de cada integrante del equipo, por id. */
  assignees: Record<string, string>;
  companyName?: string | null;
}

export const eventTitle = (event: LeadEvent, { assignees, companyName }: EventNames) => {
  switch (event.type) {
    case 'created':
      return CREATED_TITLE[event.payload?.source as LeadSource] ?? 'Lead creado';
    case 'form_resubmitted':
      return 'Volvió a escribir';
    case 'whatsapp_in':
      return 'Mensaje de WhatsApp';
    case 'status_changed':
      return `Cambio de estado: ${statusName(event.fromStatus)} → ${statusName(event.toStatus)}`;
    case 'assigned': {
      const to = event.payload?.to;
      if (typeof to !== 'string') return 'Quedó sin responsable';
      return `Asignado a ${assignees[to] ?? 'un integrante que ya no está en el equipo'}`;
    }
    case 'note':
      return 'Nota';
    case 'converted':
      return companyName ? `Convertido en cliente: ${companyName}` : 'Convertido en cliente';
    default:
      return 'Actividad';
  }
};

/** La línea de detalle del hito: el motivo del descarte (si lo es) y la nota. */
export const eventDetail = (event: LeadEvent) => {
  const reason = DISCARD_LABEL[event.payload?.discardReason as LeadDiscardReason];
  const explanation = event.payload?.discardNote;
  const parts = [
    reason && `Motivo: ${reason}`,
    typeof explanation === 'string' ? explanation : null,
    event.note,
  ].filter(Boolean);
  return parts.join(' · ') || null;
};

const PAYLOAD_LABEL: Record<string, string> = {
  contactName: 'Nombre de contacto',
  companyName: 'Empresa',
  city: 'Ciudad',
  driversCount: 'Choferes',
  ordersPerDay: 'Pedidos por día',
  email: 'Correo',
  phone: 'Teléfono',
  source: 'Origen',
  message: 'Mensaje',
};
/** La UTM tiene su propia sección y el responsable de una carga manual es un id interno. */
const PAYLOAD_HIDDEN = new Set(['utm', 'assignedTo']);

const readableValue = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (Array.isArray(value)) return value.map(readableValue).filter(Boolean).join(', ');
  if (typeof value === 'object')
    return Object.entries(value)
      .map(([key, item]) => [key, readableValue(item)])
      .filter(([, item]) => item)
      .map(([key, item]) => `${key}: ${item}`)
      .join(', ');
  return String(value).trim();
};

/** «Lo que mandó»: primero los campos conocidos, después los que sume el formulario; los vacíos no se muestran. */
export const payloadItems = (payload: Record<string, unknown>) => {
  const known = Object.keys(PAYLOAD_LABEL);
  const extra = Object.keys(payload).filter((key) => !known.includes(key) && !PAYLOAD_HIDDEN.has(key));
  return [...known, ...extra].flatMap((key) => {
    const raw = readableValue(payload[key]);
    if (!raw) return [];
    const value = key === 'source' ? (SOURCE_LABEL[raw as LeadSource] ?? raw) : raw;
    return [{ label: PAYLOAD_LABEL[key] ?? key, value, wide: key === 'message' }];
  });
};

const UTM_LABEL = [
  ['utmSource', 'Origen'],
  ['utmMedium', 'Medio'],
  ['utmCampaign', 'Campaña'],
  ['page', 'Página'],
  ['referrer', 'Referrer'],
] as const;

export const utmItems = (utm: Record<string, string> | null) =>
  UTM_LABEL.flatMap(([key, label]) => {
    const value = readableValue(utm?.[key]);
    return value ? [{ label, value }] : [];
  });
