import { SESSION_CLOSED_MESSAGE, SESSION_REPLACED_MESSAGE } from './panelSession';
import { isAxiosError } from 'axios';

/** Forma de los errores de la API (filtro global de Nest). */
interface ErrorBody {
  message?: string | string[];
  error?: string;
  statusCode?: number;
  /** Código estable del back (en inglés) para decidir sin depender del texto, p. ej. `INVALID_ID`. */
  code?: string;
}

/** Código del 403 de un módulo no habilitado (`ModuloGuard` del back, DISENO-PLATAFORMA-ORIXTECH §5.8). */
export const MODULE_DISABLED_CODE = 'MODULE_DISABLED';

/** Código del 403 de una empresa suspendida por la plataforma (también viaja en el socket). */
export const COMPANY_SUSPENDED_CODE = 'COMPANY_SUSPENDED';

/** Lo que se le dice a la empresa cuando llega un `MODULE_DISABLED` (§5.8). */
export const MODULE_DISABLED_MESSAGE = 'Esta función no está disponible para tu empresa';

const MISSING_DISTRIBUTOR_MESSAGE = 'Esta acción es de una empresa: la hace un administrador de esa empresa';

/** Un error de la API ya interpretado: estado HTTP y mensajes legibles. */
export class ApiError extends Error {
  constructor(
    readonly status: number | null,
    readonly messages: string[],
    readonly code: string | null = null,
  ) {
    super(messages[0] ?? 'Error inesperado');
    this.name = 'ApiError';
  }

  get notFound(): boolean {
    return this.status === 404;
  }

  /** 400 por un id que no es UUID (`/cosas/abc`): para una ficha es lo mismo que "no existe". */
  get invalidId(): boolean {
    return this.status === 400 && this.code === 'INVALID_ID';
  }

  /** 400 por falta de empresa: el administrador general pidió desde la plataforma algo que es de una empresa. */
  get missingDistributor(): boolean {
    return this.status === 400 && this.messages.includes(MISSING_DISTRIBUTOR_MESSAGE);
  }

  get forbidden(): boolean {
    return this.status === 403;
  }

  /** 403 `MODULE_DISABLED`: la función es de un módulo que la plataforma no le habilitó a la empresa. */
  get moduleDisabled(): boolean {
    return this.status === 403 && this.code === MODULE_DISABLED_CODE;
  }

  /** 403 `COMPANY_SUSPENDED`: la plataforma suspendió la empresa de quien pide. */
  get companySuspended(): boolean {
    return this.status === 403 && this.code === COMPANY_SUSPENDED_CODE;
  }

  /** 429: el back limita las consultas por minuto (p. ej. `POST /users/check-exists`, 10 por IP). */
  get rateLimited(): boolean {
    return this.status === 429;
  }
}

const isErrorBody = (value: unknown): value is ErrorBody =>
  typeof value === 'object' && value !== null && ('message' in value || 'statusCode' in value);

/** El back responde «Falta la distribuidora…» (pensado para el header): en el panel se explica quién lo hace. */
const MISSING_DISTRIBUTOR = /^Falta la distribuidora/;

/** El límite de pedidos del back (`ThrottlerException: Too Many Requests`) no le dice nada a quien opera el panel. */
const RATE_LIMITED_MESSAGE = 'Hiciste demasiados intentos seguidos: esperá un minuto y volvé a intentar';

/** `PATCH /incidents/:id/resolve` responde 409 con el endpoint en el texto: en el panel el cierre es «Resolver impago». */
const UNPAID_INCIDENT = /^La incidencia de cobro impago se cierra/;
const UNPAID_INCIDENT_MESSAGE =
  'Una incidencia de cobro impago se cierra resolviendo el cobro del pedido: usá «Resolver impago» en el pedido';

/** 403 de la API en modo soporte cuando el acceso no incluye archivos o exportes. */
const SCOPE_REQUIRED_MESSAGE =
  'Este acceso de soporte no incluye archivos ni exportes: para verlos, pedí otro acceso con ese alcance';

/**
 * Los 401 con los que la API rechaza una cuenta (`code` del `AuthGuard` del back). El texto de la API es el mismo para
 * las tres aplicaciones; acá se dice lo que le sirve a quien quiso entrar al panel.
 */
export const AUTH_REJECTION_MESSAGES: Readonly<Record<string, string>> = {
  INVALID_CLIENT_SOURCE_ROLE: 'Esta cuenta es de cliente o de chofer: usá la app. El panel es para administradores',
  ACCOUNT_BLOCKED: 'Tu cuenta está bloqueada. Contactá al administrador',
  USER_NOT_FOUND:
    'No hay una cuenta del panel con ese correo. Si recién te dieron de alta, pedile al administrador que la revise',
  USER_WITHOUT_ROLE: 'Tu cuenta todavía no tiene un rol asignado. Contactá al administrador',
  ADMIN_WITHOUT_DISTRIBUTOR: 'Tu cuenta no tiene una empresa asignada. Contactá al administrador',
  SESSION_REPLACED: SESSION_REPLACED_MESSAGE,
  SESSION_CLOSED: SESSION_CLOSED_MESSAGE,
  SESSION_INVALID: SESSION_CLOSED_MESSAGE,
  SESSION_REQUIRED: SESSION_CLOSED_MESSAGE,
};

/**
 * Reglas del negocio del veto, los topes del plan y la restauración de una baja (`code` del back, estable). El panel dice
 * lo que le sirve a quien opera; el texto del back es el respaldo para el resto de los códigos.
 */
export const ACCOUNT_RULE_MESSAGES: Readonly<Record<string, string>> = {
  CUSTOMER_ALREADY_VETOED: 'Este cliente ya está vetado: se actualizó la ficha',
  CUSTOMER_NOT_VETOED: 'Este cliente ya no está vetado: se actualizó la ficha',
  PLAN_LIMIT_REACHED:
    'Tu plan ya llegó al máximo de choferes o administradores. Para sumar a alguien, dá de baja a otro o pedí un plan mayor',
  CUSTOMER_RESTORE_NOT_ALLOWED:
    'Las cuentas de clientes no se restauran desde el panel: el cliente es de la plataforma y compra en varias empresas',
  COMPANY_ACCOUNT_RESTORE_NOT_ALLOWED: 'Las cuentas de una empresa las restaura su administrador, no la plataforma',
  USER_NOT_DELETED: 'Esta cuenta no está dada de baja: se actualizó la lista',
  USER_RESTORE_CONFLICT: 'El correo o el teléfono de esta cuenta ya los usa otra cuenta activa: no se puede restaurar',
  AUTH_PROVIDER_UNAVAILABLE:
    'No se pudo habilitar la cuenta de acceso (el servicio de ingreso no respondió). La cuenta sigue dada de baja: reintentá en un momento',
  COMPANY_SUSPENDED: 'Tu empresa está suspendida. Escribile a OrixTech',
  COMPANY_STATUS_UNCHANGED: 'La empresa ya estaba en ese estado: se actualizó la información',
  COMPANY_STATUS_TRANSITION_INVALID: 'Ese cambio de estado no está permitido desde el estado actual de la empresa',
  COMPANY_STATUS_NOT_MANAGEABLE:
    'El estado de esta empresa lo maneja la facturación (deuda, restricción o baja): no se cambia desde acá',
  COMPANY_STATUS_CACHE_UNAVAILABLE: 'No se pudo aplicar el cambio ahora, probá de nuevo en un momento',
  PLATFORM_COMPANY_CANNOT_BE_SUSPENDED: 'La empresa propia de la plataforma no se puede suspender',
  AUTH_ACCOUNT_MISSING:
    'La cuenta de acceso ya no existe en el servicio de ingreso: no se puede restaurar. Hay que dar de alta a la persona de nuevo',
};

const LEAD_RULE_MESSAGES: Readonly<Record<string, string>> = {
  LEAD_NOT_FOUND: 'El lead ya no existe',
  LEAD_STATUS_TRANSITION_INVALID: 'Ese cambio de estado no está permitido',
  LEAD_STATUS_UNCHANGED: 'El lead ya está en ese estado',
  LEAD_CUSTOMER_NOT_MANUAL: 'Un cliente sólo se crea al completar el alta guiada',
  LEAD_CUSTOMER_IS_FINAL: 'Un lead convertido en cliente no puede cambiar de estado',
  LEAD_DISCARD_REASON_REQUIRED: 'Indicá el motivo del descarte',
  LEAD_DISCARD_NOTE_REQUIRED: 'Explicá el motivo del descarte',
  LEAD_REOPEN_NOTE_REQUIRED: 'Al reabrir el lead tenés que dejar una nota',
  LEAD_CLOSED_FOR_EDITING: 'Un lead descartado o convertido sólo admite notas',
  LEAD_IS_CUSTOMER: 'Un cliente no se puede dar de baja como spam',
  LEAD_NOT_CONVERTIBLE: 'Este lead no se puede convertir en una empresa',
  LEAD_ASSIGNEE_INVALID: 'El responsable elegido no es un integrante activo del equipo',
};

const friendly = (status: number | null, messages: string[], code?: string | null): string[] => {
  if (code && code in ACCOUNT_RULE_MESSAGES && (status === 403 || status === 409 || status === 503)) {
    return [ACCOUNT_RULE_MESSAGES[code]];
  }
  if (code && code in LEAD_RULE_MESSAGES) return [LEAD_RULE_MESSAGES[code]];
  if (status === 401 && code && code in AUTH_REJECTION_MESSAGES) return [AUTH_REJECTION_MESSAGES[code]];
  if (code === 'SUPPORT_SCOPE_REQUIRED') return [SCOPE_REQUIRED_MESSAGE];
  if (code === MODULE_DISABLED_CODE) return [MODULE_DISABLED_MESSAGE];
  // Un 429 con `code` es una regla del negocio con su texto (`ATTACHMENT_DAILY_LIMIT`, `CHAT_RATE_LIMITED`): se muestra
  // tal cual. Sin `code` es el límite genérico de pedidos.
  if (status === 429) return code ? messages : [RATE_LIMITED_MESSAGE];
  if (status === 409) return messages.map((m) => (UNPAID_INCIDENT.test(m) ? UNPAID_INCIDENT_MESSAGE : m));
  return status === 400
    ? messages.map((m) => (MISSING_DISTRIBUTOR.test(m) ? MISSING_DISTRIBUTOR_MESSAGE : m))
    : messages;
};

/** Convierte cualquier error (de axios o no) en un ApiError. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isAxiosError(error)) {
    const status = error.response?.status ?? null;
    const body: unknown = error.response?.data;
    if (isErrorBody(body) && body.message) {
      return new ApiError(
        status,
        friendly(status, Array.isArray(body.message) ? body.message : [body.message], body.code),
        body.code ?? null,
      );
    }
    if (status === null) return new ApiError(null, ['No se pudo conectar con el servidor']);
    return new ApiError(status, friendly(status, [`Error ${status}`]));
  }
  if (error instanceof Error) return new ApiError(null, [error.message]);
  return new ApiError(null, ['Error inesperado']);
}

/** Un error de la API GraphQL: el texto y, en `extensions`, el `code` y el estado HTTP equivalente. */
export interface GraphqlErrorBody {
  message: string;
  extensions?: { code?: unknown; statusCode?: unknown };
}

/** Convierte un error de la API GraphQL en el mismo ApiError que un error REST con ese estado y `code`. */
export function apiErrorFromGraphql({ message, extensions }: GraphqlErrorBody): ApiError {
  const status = typeof extensions?.statusCode === 'number' ? extensions.statusCode : null;
  const code = typeof extensions?.code === 'string' ? extensions.code : null;
  return new ApiError(status, friendly(status, [message], code), code);
}

/** El mensaje para mostrarle al usuario. */
export const errorMessage = (error: unknown): string => toApiError(error).messages.join('. ');

/** `FileReader` en vez de `Blob.text()`: más viejo, pero lo soportan todos los navegadores (y el jsdom de los tests). */
const readBlobAsText = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer la respuesta'));
    reader.readAsText(blob);
  });

/**
 * Para pedidos con `responseType: 'blob'` (descargar un adjunto): si fallan, el cuerpo del
 * error también viaja como `Blob` (axios no distingue responseType entre éxito y error), así
 * que `toApiError` no lo puede leer directo y muestra "Error 404" en vez del mensaje real.
 * Esto lee ese blob como texto e intenta interpretarlo como el JSON de siempre.
 */
export async function toApiErrorFromBlob(error: unknown): Promise<ApiError> {
  if (isAxiosError(error) && error.response?.data instanceof Blob) {
    const status = error.response.status;
    try {
      const body: unknown = JSON.parse(await readBlobAsText(error.response.data));
      if (isErrorBody(body) && body.message) {
        return new ApiError(
          status,
          friendly(status, Array.isArray(body.message) ? body.message : [body.message], body.code),
          body.code ?? null,
        );
      }
    } catch {
      // El cuerpo no era JSON legible: sigue con el mensaje genérico de toApiError.
    }
  }
  return toApiError(error);
}
