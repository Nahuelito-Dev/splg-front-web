import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { ApiError, errorMessage } from '../../services/api/errors';
import { restoreBlockedMessage, restoreConfirmation, restoreError } from './staffRemoval';

const axiosError = (status: number, code: string, message = 'texto del back') =>
  new AxiosError('fail', String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { statusCode: status, message, code },
  });

describe('motivos de un «Restaurar» apagado', () => {
  it('no hay motivo si se puede restaurar', () => {
    expect(restoreBlockedMessage({ canRestore: true, restoreBlockedReason: null })).toBeUndefined();
  });

  it.each([
    ['PLAN_LIMIT_REACHED', 'plan ya llegó al máximo'],
    ['USER_RESTORE_CONFLICT', 'ya los usa otra cuenta activa'],
    ['STAFF_ROLE_TARGET_OUTRANKS', 'más permisos que el tuyo'],
    ['PERMISSION_DENIED', 'no tiene el permiso'],
    ['COMPANY_ACCOUNT_RESTORE_NOT_ALLOWED', 'las restaura su administrador'],
  ])('%s se dice en castellano', (code, fragment) => {
    expect(restoreBlockedMessage({ canRestore: false, restoreBlockedReason: code })).toContain(fragment);
  });

  it('un código desconocido o ausente cae en un texto general, nunca en el código crudo', () => {
    expect(restoreBlockedMessage({ canRestore: false, restoreBlockedReason: 'ALGO_NUEVO' })).toBe(
      'Esta cuenta no se puede restaurar por ahora',
    );
    expect(restoreBlockedMessage({ canRestore: false, restoreBlockedReason: null })).toBe(
      'Esta cuenta no se puede restaurar por ahora',
    );
  });
});

describe('confirmación de restaurar', () => {
  it('explica que vuelven la cuenta, el legajo y el vehículo', () => {
    const { text, title } = restoreConfirmation({ fullName: 'Ana Pérez', role: 'delivery' });
    expect(title).toBe('¿Restaurar al chofer?');
    expect(text).toContain('Ana Pérez');
    expect(text).toContain('cuenta');
    expect(text).toContain('legajo');
    expect(text).toContain('vehículo');
  });

  it('sin nombre usa el rol', () => {
    expect(restoreConfirmation({ fullName: null, role: 'admin' }).text).toContain('el administrador');
  });
});

describe('errores de restaurar', () => {
  it('409 PLAN_LIMIT_REACHED y 503 AUTH_PROVIDER_UNAVAILABLE llevan su mensaje del panel', () => {
    expect(errorMessage(restoreError(axiosError(409, 'PLAN_LIMIT_REACHED')))).toContain('plan ya llegó al máximo');
    expect(errorMessage(restoreError(axiosError(503, 'AUTH_PROVIDER_UNAVAILABLE')))).toContain('reintentá');
  });

  it('404 se explica como lista desactualizada', () => {
    const error = restoreError(axiosError(404, 'NOT_FOUND', 'User not found'));
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(404);
    expect(errorMessage(error)).toContain('se actualizó la lista');
  });
});
