import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/api/errors';
import type { EmailOutboxItem } from '../../../services/api/types';
import { failed, loading, mutation, ok } from '../../../test/pageTest';
import { EMAIL_ERROR_MESSAGE } from '../emailOutboxRules';

const state = vi.hoisted(() => ({
  allowed: true,
  detail: undefined as unknown,
  resend: undefined as unknown,
  discard: undefined as unknown,
}));
vi.mock('../../../hooks', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  usePermiso: (code: string) => ({ allowed: state.allowed && code === 'avisos.reenviar', known: true }),
}));
vi.mock('../../../utils/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../../../services/queries/emailOutbox', () => ({
  useEmailOutboxDetail: () => state.detail,
  useResendEmail: () => state.resend,
  useDiscardEmail: () => state.discard,
}));

import { FailedEmailDrawer } from './FailedEmailDrawer';

const NOW = new Date('2026-12-01T12:00:00Z').getTime();
const row = (over: Partial<EmailOutboxItem> = {}): EmailOutboxItem => ({
  id: 'e-1',
  type: 'ADMIN_NOTIFICATION',
  typeLabel: 'Aviso al administrador',
  recipientMasked: 'n***@dominio.com',
  subject: 'Stock bajo',
  status: 'failed',
  attempts: 8,
  maxAttempts: 8,
  nextAttemptAt: null,
  lastError: 'rechazado por el proveedor',
  lastErrorKind: 'rejected',
  createdAt: '2026-11-30T15:30:00Z',
  sentAt: null,
  closedAt: null,
  discardReason: null,
  orderId: null,
  canResend: true,
  ...over,
});
const detailOf = (over: Partial<EmailOutboxItem> = {}, extra: Record<string, unknown> = {}) =>
  ok({
    ...row(over),
    expiresAt: null,
    manualResends: 0,
    attemptLog: [
      { at: '2026-11-30T15:31:00Z', kind: 'provider_down', error: '503', ms: 420 },
      { at: '2026-11-30T15:40:00Z', kind: 'rejected', error: 'Dirección rechazada', ms: 300 },
    ],
    notifications: [
      {
        notificationLogId: 'n-1',
        createdAt: '2026-11-30T16:00:00Z',
        channel: 'email',
        type: 'ADMIN_NOTIFICATION',
        recipientMasked: 'n***@dominio.com',
        subject: 'Stock bajo',
        status: 'failed',
        error: 'Falló el envío',
        orderId: null,
        distributorId: 'd1',
      },
    ],
    ...extra,
  });

const renderDrawer = (item: EmailOutboxItem | null = row()) =>
  render(
    <MemoryRouter>
      <FailedEmailDrawer item={item} now={NOW} onClose={vi.fn()} />
    </MemoryRouter>,
  );
const calls = (m: unknown) =>
  (m as ReturnType<typeof mutation>).mutate as unknown as ReturnType<
    typeof vi.fn<[unknown, { onSuccess: () => void; onError: (e: unknown) => void }]>
  >;

beforeEach(() => {
  state.allowed = true;
  state.detail = detailOf();
  state.resend = mutation();
  state.discard = mutation();
});
afterEach(cleanup);

describe('FailedEmailDrawer', () => {
  it('sin correo no pinta nada', () => {
    renderDrawer(null);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('muestra el destinatario enmascarado, el último error, los intentos y los avisos', () => {
    renderDrawer();
    expect(screen.getByRole('dialog', { name: 'Aviso al administrador' })).toBeInTheDocument();
    expect(screen.getByText('n***@dominio.com')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent(
      'El proveedor rechazó el correo: rechazado por el proveedor',
    );
    expect(screen.getByText('8 de 8')).toBeInTheDocument();
    expect(screen.getByText('Dirección rechazada')).toBeInTheDocument();
    expect(screen.getByText('Falló el envío')).toBeInTheDocument();
  });

  it('un correo reintentando muestra «próximo intento en…»', () => {
    const pending = row({ status: 'pending', attempts: 2, nextAttemptAt: '2026-12-01T12:10:00Z', canResend: false });
    state.detail = detailOf(pending);
    renderDrawer(pending);
    expect(screen.getByText('Reintentando')).toBeInTheDocument();
    expect(screen.getByText('próximo intento en 10 min')).toBeInTheDocument();
  });

  it('«Reenviar» se ofrece sólo si canResend', () => {
    renderDrawer();
    expect(screen.getByRole('button', { name: 'Reenviar' })).toBeInTheDocument();
    cleanup();
    state.detail = detailOf({ canResend: false });
    renderDrawer(row({ canResend: false }));
    expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
    expect(screen.getByText(/no se puede reenviar/)).toBeInTheDocument();
  });

  it('reenviar llama a la acción con el id del correo', () => {
    renderDrawer();
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar' }));
    expect(calls(state.resend)).toHaveBeenCalledWith('e-1', expect.anything());
  });

  it.each(Object.keys(EMAIL_ERROR_MESSAGE))('un 409 %s se muestra y no se toma por éxito', async (code) => {
    renderDrawer();
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar' }));
    calls(state.resend).mock.calls[0][1].onError(new ApiError(409, ['crudo'], code));
    await waitFor(() => expect(screen.getAllByRole('alert')[0]).toHaveTextContent(EMAIL_ERROR_MESSAGE[code]));
  });

  it('descartar pide el motivo (opcional) y lo manda', () => {
    renderDrawer();
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Ya lo resolvió por teléfono' } });
    fireEvent.click(screen.getByRole('button', { name: 'Descartar correo' }));
    expect(calls(state.discard)).toHaveBeenCalledWith(
      { id: 'e-1', reason: 'Ya lo resolvió por teléfono' },
      expect.anything(),
    );
  });

  it('descartar sin motivo también se puede', () => {
    renderDrawer();
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar correo' }));
    expect(calls(state.discard)).toHaveBeenCalledWith({ id: 'e-1', reason: undefined }, expect.anything());
  });

  it('un error al descartar se muestra', async () => {
    renderDrawer();
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar correo' }));
    calls(state.discard).mock.calls[0][1].onError(new ApiError(409, ['x'], 'EMAIL_SENDING'));
    await waitFor(() => expect(screen.getAllByRole('alert')[0]).toHaveTextContent('Se está enviando'));
  });

  it('un correo enviado o descartado no se descarta ni se reenvía', () => {
    state.detail = detailOf({ status: 'sent', canResend: false, lastError: null });
    renderDrawer(row({ status: 'sent', canResend: false }));
    expect(screen.queryByRole('button', { name: 'Descartar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
  });

  it('sin el permiso avisos.reenviar no hay acciones y se dice por qué', () => {
    state.allowed = false;
    renderDrawer();
    expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descartar' })).not.toBeInTheDocument();
    expect(screen.getByText(/hace falta el permiso/)).toBeInTheDocument();
  });

  it('cargando el detalle muestra un esqueleto, no los intentos', () => {
    state.detail = loading();
    renderDrawer();
    expect(screen.queryByText('Intentos de envío')).not.toBeInTheDocument();
  });

  it('si el detalle falla lo dice y reintenta', () => {
    const refetch = vi.fn();
    state.detail = failed(refetch);
    renderDrawer();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('un correo descartado dice por qué', () => {
    state.detail = detailOf({ status: 'discarded', discardReason: 'expired', canResend: false });
    renderDrawer(row({ status: 'discarded', discardReason: 'expired', canResend: false }));
    expect(screen.getByText('Venció antes de poder enviarse')).toBeInTheDocument();
  });
});
