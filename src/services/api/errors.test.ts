import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_RULE_MESSAGES, ApiError, errorMessage, toApiError, toApiErrorFromBlob } from './errors';

const axiosError = (status: number | null, data?: unknown) => {
  const error = new AxiosError('fallo');
  if (status !== null) {
    error.response = { status, data, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } };
  }
  return error;
};

describe('toApiError', () => {
  it('toma los mensajes de validación de la API', () => {
    const error = toApiError(axiosError(400, { message: ['email inválido', 'password corto'], statusCode: 400 }));
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.messages).toEqual(['email inválido', 'password corto']);
  });

  it('distingue 404 y 403', () => {
    expect(toApiError(axiosError(404, { message: 'no' })).notFound).toBe(true);
    expect(toApiError(axiosError(403, { message: 'no' })).forbidden).toBe(true);
  });

  it('el 403 STAFF_ROLE_TARGET_OUTRANKS se muestra con el mensaje del back, tal cual', () => {
    const message = 'No podés cambiarle el rol: tiene permisos que vos no tenés («stock.gestionar»)';
    const error = toApiError(axiosError(403, { message, code: 'STAFF_ROLE_TARGET_OUTRANKS' }));
    expect(error.code).toBe('STAFF_ROLE_TARGET_OUTRANKS');
    expect(errorMessage(error)).toBe(message);
  });

  it('el 403 por alcance del modo soporte explica qué falta pedir (también en descargas)', () => {
    const error = toApiError(axiosError(403, { message: 'Forbidden', code: 'SUPPORT_SCOPE_REQUIRED' }));
    expect(error.code).toBe('SUPPORT_SCOPE_REQUIRED');
    expect(error.message).toMatch(/no incluye archivos ni exportes/);
  });

  it('el 403 MODULE_DISABLED se muestra como «no está disponible» (sin hablar de planes ni módulos) y se reconoce por su código', () => {
    const error = toApiError(
      axiosError(403, { message: 'La función «Lector de documentos» no está habilitada', code: 'MODULE_DISABLED' }),
    );
    expect(error.moduleDisabled).toBe(true);
    expect(error.message).toBe('Esta función no está disponible para tu empresa');
    expect(error.message).not.toMatch(/\bplan\b|m[óo]dulo|habilitad/i);
    expect(toApiError(axiosError(403, { message: 'Sin permiso', code: 'PERMISSION_DENIED' })).moduleDisabled).toBe(
      false,
    );
  });

  it('la falta de distribuidora se muestra como pide el panel', () => {
    const message = 'Falta la distribuidora: enviá el header X-Distributor (slug o id)';
    expect(errorMessage(axiosError(400, { message }))).toBe(
      'Esta acción es de una empresa: la hace un administrador de esa empresa',
    );
    expect(errorMessage(axiosError(403, { message }))).toBe(message);
  });

  it('el límite de consultas (429) se explica en castellano, venga o no con cuerpo', () => {
    const expected = 'Hiciste demasiados intentos seguidos: esperá un minuto y volvé a intentar';
    const withBody = axiosError(429, { statusCode: 429, message: 'ThrottlerException: Too Many Requests' });
    expect(errorMessage(withBody)).toBe(expected);
    expect(toApiError(withBody).rateLimited).toBe(true);
    expect(errorMessage(axiosError(429))).toBe(expected);
    expect(toApiError(axiosError(409, { message: 'x' })).rateLimited).toBe(false);
  });

  it('un 429 con código es una regla del negocio: se muestra el texto de la API', () => {
    const message = 'Ya mandaste 30 archivos hoy. Vas a poder mandar más mañana.';
    const error = axiosError(429, { statusCode: 429, message, code: 'ATTACHMENT_DAILY_LIMIT' });
    expect(errorMessage(error)).toBe(message);
    expect(toApiError(error).rateLimited).toBe(true);
  });

  it('cerrar la incidencia de un impago (409) manda a «Resolver impago» en vez de mostrar el endpoint', () => {
    const message =
      'La incidencia de cobro impago se cierra resolviendo el cobro del pedido: PATCH /orders/:id/payment/resolve-unpaid';
    expect(errorMessage(axiosError(409, { message }))).toBe(
      'Una incidencia de cobro impago se cierra resolviendo el cobro del pedido: usá «Resolver impago» en el pedido',
    );
    expect(errorMessage(axiosError(409, { message: 'La transferencia ya se confirmó: no se cambia' }))).toBe(
      'La transferencia ya se confirmó: no se cambia',
    );
  });

  it('un id que no es UUID es un id inválido (por el código del back, no por el texto); otro 400 no', () => {
    expect(
      toApiError(axiosError(400, { message: 'El identificador no es válido', code: 'INVALID_ID' })).invalidId,
    ).toBe(true);
    expect(toApiError(axiosError(400, { message: 'El identificador no es válido' })).invalidId).toBe(false);
    expect(toApiError(axiosError(400, { message: 'otro', code: 'INVALID_ID' })).messages).toEqual(['otro']);
    expect(toApiError(axiosError(400, { message: 'Falta la distribuidora' })).invalidId).toBe(false);
    expect(toApiError(axiosError(404, { message: 'no' })).invalidId).toBe(false);
  });

  it.each([
    [
      'INVALID_CLIENT_SOURCE_ROLE',
      'Esta cuenta es de cliente o de chofer: usá la app. El panel es para administradores',
    ],
    ['ACCOUNT_BLOCKED', 'Tu cuenta está bloqueada. Contactá al administrador'],
    [
      'USER_NOT_FOUND',
      'No hay una cuenta del panel con ese correo. Si recién te dieron de alta, pedile al administrador que la revise',
    ],
    ['USER_WITHOUT_ROLE', 'Tu cuenta todavía no tiene un rol asignado. Contactá al administrador'],
    ['ADMIN_WITHOUT_DISTRIBUTOR', 'Tu cuenta no tiene una empresa asignada. Contactá al administrador'],
  ])('el 401 %s dice el motivo real, no el texto genérico de la API', (code, message) => {
    const error = toApiError(
      axiosError(401, { message: 'Usuario inexistente o sin un rol válido para esta aplicación', code }),
    );
    expect(error.message).toBe(message);
    expect(error.code).toBe(code);
    expect(error.status).toBe(401);
  });

  it('un 401 sin código, o con uno que no es de la cuenta, conserva el texto de la API', () => {
    expect(toApiError(axiosError(401, { message: 'Falta el token de acceso', code: 'MISSING_TOKEN' })).message).toBe(
      'Falta el token de acceso',
    );
    expect(toApiError(axiosError(401, { message: 'Token inválido' })).message).toBe('Token inválido');
  });

  it('el código de cuenta sólo se traduce en un 401', () => {
    expect(toApiError(axiosError(403, { message: 'Otro motivo', code: 'ACCOUNT_BLOCKED' })).message).toBe(
      'Otro motivo',
    );
  });

  it('sin respuesta es un problema de conexión', () => {
    expect(errorMessage(axiosError(null))).toBe('No se pudo conectar con el servidor');
  });

  it('cualquier otra cosa no rompe', () => {
    expect(errorMessage('texto')).toBe('Error inesperado');
    expect(errorMessage(new Error('x'))).toBe('x');
  });
});

describe('reglas de veto, topes del plan y restauración (code del back)', () => {
  const cases: [number, string][] = [
    [409, 'CUSTOMER_ALREADY_VETOED'],
    [409, 'CUSTOMER_NOT_VETOED'],
    [409, 'PLAN_LIMIT_REACHED'],
    [403, 'CUSTOMER_RESTORE_NOT_ALLOWED'],
    [403, 'COMPANY_ACCOUNT_RESTORE_NOT_ALLOWED'],
    [409, 'USER_NOT_DELETED'],
    [409, 'USER_RESTORE_CONFLICT'],
    [503, 'AUTH_PROVIDER_UNAVAILABLE'],
    [409, 'AUTH_ACCOUNT_MISSING'],
  ];

  it.each(cases)('el %i %s se explica con el texto del panel y conserva el code', (status, code) => {
    const error = toApiError(axiosError(status, { message: 'texto del back', code }));
    expect(error.code).toBe(code);
    expect(error.status).toBe(status);
    expect(error.messages).toEqual([ACCOUNT_RULE_MESSAGES[code]]);
  });

  it('el tope del plan dice que el plan llegó al máximo y qué hacer', () => {
    const error = toApiError(axiosError(409, { message: 'x', code: 'PLAN_LIMIT_REACHED' }));
    expect(errorMessage(error)).toMatch(/plan ya llegó al máximo/);
  });

  it('un 503 de Firebase aclara que la cuenta sigue dada de baja y que se puede reintentar', () => {
    const error = toApiError(axiosError(503, { message: 'x', code: 'AUTH_PROVIDER_UNAVAILABLE' }));
    expect(errorMessage(error)).toMatch(/sigue dada de baja.*reintentá/);
  });

  it('un 409 sin esos códigos conserva el texto del back', () => {
    expect(errorMessage(toApiError(axiosError(409, { message: 'Ya existe', code: 'OTRO' })))).toBe('Ya existe');
  });
});

describe('toApiErrorFromBlob', () => {
  const blobError = (status: number, body: unknown) =>
    axiosError(status, new Blob([JSON.stringify(body)], { type: 'application/json' }));

  it('lee el blob del error y muestra el mensaje real del back', async () => {
    const error = await toApiErrorFromBlob(blobError(404, { message: 'Adjunto no encontrado', statusCode: 404 }));
    expect(error.status).toBe(404);
    expect(error.messages).toEqual(['Adjunto no encontrado']);
  });

  it('un blob que no es JSON no rompe: cae al mensaje genérico', async () => {
    const error = await toApiErrorFromBlob(axiosError(500, new Blob(['no es json'])));
    expect(error.status).toBe(500);
    expect(error.messages).toEqual(['Error 500']);
  });

  it('un error que no es de un pedido con blob se comporta como toApiError', async () => {
    const error = await toApiErrorFromBlob(axiosError(400, { message: 'email inválido' }));
    expect(error.messages).toEqual(['email inválido']);
  });
});

describe('empresa suspendida y cambios de estado', () => {
  it('el 403 COMPANY_SUSPENDED se reconoce y se dice en castellano', () => {
    const error = toApiError(axiosError(403, { message: 'Company suspended', code: 'COMPANY_SUSPENDED' }));
    expect(error.companySuspended).toBe(true);
    expect(errorMessage(error)).toBe('Tu empresa está suspendida. Escribile a OrixTech');
    expect(toApiError(axiosError(403, { message: 'no', code: 'PERMISSION_DENIED' })).companySuspended).toBe(false);
  });

  it('los 409 del cambio de estado salen en castellano por su código', () => {
    for (const code of [
      'COMPANY_STATUS_UNCHANGED',
      'COMPANY_STATUS_TRANSITION_INVALID',
      'COMPANY_STATUS_NOT_MANAGEABLE',
      'PLATFORM_COMPANY_CANNOT_BE_SUSPENDED',
    ]) {
      const error = toApiError(axiosError(409, { message: 'english', code }));
      expect(errorMessage(error)).toBe(ACCOUNT_RULE_MESSAGES[code]);
      expect(errorMessage(error)).not.toBe('english');
    }
  });

  it('el 503 COMPANY_STATUS_CACHE_UNAVAILABLE sale en castellano', () => {
    const error = toApiError(axiosError(503, { message: 'x', code: 'COMPANY_STATUS_CACHE_UNAVAILABLE' }));
    expect(errorMessage(error)).toBe('No se pudo aplicar el cambio ahora, probá de nuevo en un momento');
  });
});
