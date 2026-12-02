import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmailOutboxItem } from '../../services/api/types';
import { failed, loading, mutation, ok } from '../../test/pageTest';

const perms = vi.hoisted(() => ({ needsDistributor: false, allowed: true }));
vi.mock('../../hooks', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  usePermissions: () => ({ needsDistributor: perms.needsDistributor }),
  usePermiso: (code: string) => ({ allowed: perms.allowed && code === 'avisos.reenviar', known: true }),
  useDebounce: <T,>(value: T) => value,
}));
vi.mock('../../hooks/useMinuteClock', () => ({ useMinuteClock: () => new Date('2026-12-01T12:00:00Z').getTime() }));

const state = vi.hoisted(() => ({
  list: undefined as unknown,
  detail: undefined as unknown,
  filters: [] as unknown[],
  enabled: [] as boolean[],
}));
vi.mock('../../services/queries/emailOutbox', () => ({
  useEmailOutbox: (filters: unknown, enabled: boolean) => {
    state.filters.push(filters);
    state.enabled.push(enabled);
    return state.list;
  },
  useEmailOutboxDetail: () => state.detail,
  useResendEmail: () => mutation(),
  useDiscardEmail: () => mutation(),
}));

const item = (n: string, over: Partial<EmailOutboxItem> = {}): EmailOutboxItem => ({
  id: `00000000-0000-4000-8000-0000000000${n}`,
  type: 'ADMIN_NOTIFICATION',
  typeLabel: 'Aviso al administrador',
  recipientMasked: 'n***@dominio.com',
  subject: 'Stock bajo',
  status: 'failed',
  attempts: 8,
  maxAttempts: 8,
  nextAttemptAt: null,
  lastError: 'El proveedor rechazó el correo',
  lastErrorKind: 'rejected',
  createdAt: '2026-11-30T15:30:00Z',
  sentAt: null,
  closedAt: '2026-11-30T16:00:00Z',
  discardReason: null,
  orderId: null,
  canResend: true,
  ...over,
});

const ROWS = [
  item('01'),
  item('02', {
    type: 'PASSWORD_RESET',
    typeLabel: 'Recuperación de contraseña',
    status: 'pending',
    attempts: 2,
    nextAttemptAt: '2026-12-01T12:05:00Z',
    closedAt: null,
  }),
  item('03', {
    typeLabel: 'Bienvenida',
    status: 'discarded',
    discardReason: 'expired',
    canResend: false,
  }),
];

import { FailedEmails } from './FailedEmails';

const Search = () => <output data-testid="search">{useLocation().search}</output>;
const renderPage = (url = '/failed-emails') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <FailedEmails />
      <Search />
    </MemoryRouter>,
  );

beforeEach(() => {
  state.filters = [];
  state.enabled = [];
  perms.needsDistributor = false;
  perms.allowed = true;
  state.list = ok({ data: ROWS, total: ROWS.length, limit: 10, offset: 0 }, { isLoading: false });
  state.detail = ok({
    ...ROWS[0],
    expiresAt: null,
    manualResends: 0,
    attemptLog: [],
    notifications: [],
  });
});
afterEach(cleanup);

describe('FailedEmails', () => {
  it('arranca en los fallidos y pide al back el estado, el tipo, las fechas y la página', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Correos con problemas' })).toBeInTheDocument();
    expect(state.filters[0]).toEqual({
      status: 'failed',
      type: undefined,
      from: undefined,
      to: undefined,
      term: undefined,
      limit: 10,
      offset: 0,
    });
  });

  it('los filtros salen de la URL y se ven como chips', () => {
    renderPage('/failed-emails?status=discarded&type=WELCOME&from=2026-11-01&q=abc&page=2');
    expect(state.filters[0]).toEqual({
      status: 'discarded',
      type: 'WELCOME',
      from: '2026-11-01',
      to: undefined,
      term: 'abc',
      limit: 10,
      offset: 10,
    });
    const chips = screen.getByRole('group', { name: 'Filtros activos' });
    expect(chips).toHaveTextContent('Bienvenida');
    expect(chips).toHaveTextContent('"abc"');
  });

  it('un estado que no existe se ignora', () => {
    renderPage('/failed-emails?status=perdido');
    expect(state.filters[0]).toMatchObject({ status: undefined });
  });

  it('una página inválida cae a la primera', () => {
    renderPage('/failed-emails?page=abc');
    expect(state.filters[0]).toMatchObject({ limit: 10, offset: 0 });
    cleanup();
    state.filters = [];
    renderPage('/failed-emails?page=-3');
    expect(state.filters[0]).toMatchObject({ offset: 0 });
  });

  it('si la página pedida queda fuera de rango, vuelve a la última que existe', () => {
    state.list = ok({ data: ROWS, total: 25, limit: 10, offset: 990 }, { isLoading: false });
    renderPage('/failed-emails?page=999');
    expect(screen.getByTestId('search')).toHaveTextContent('page=3');
  });

  it('el estado «pendientes» agrupa en cola y reintentando (el filtro del back es uno solo)', () => {
    renderPage('/failed-emails?status=pending');
    expect(screen.getByRole('combobox', { name: 'Estado' })).toHaveTextContent('Pendientes (en cola o reintentando)');
    expect(state.filters[0]).toMatchObject({ status: 'pending' });
  });

  describe('en el celular (320 px), donde la tabla pasa a tarjetas con todas las columnas', () => {
    const original = window.matchMedia;
    beforeEach(() => {
      window.matchMedia = ((query: string) => ({
        matches: query.includes('max-width'),
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia;
    });
    afterEach(() => {
      window.matchMedia = original;
    });

    it('muestra cada correo con su estado: Falló, Reintentando con «próximo intento en…» y Descartado', () => {
      renderPage();
      expect(screen.queryByRole('grid')).toBeNull();
      expect(screen.getByText('Reintentando')).toBeInTheDocument();
      expect(screen.getByText('próximo intento en 5 min')).toBeInTheDocument();
      expect(screen.getAllByText('Falló').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Descartado').length).toBeGreaterThan(0);
      expect(screen.getAllByText('n***@dominio.com').length).toBeGreaterThan(0);
    });
  });

  it('lista los correos con su tipo en castellano y el asunto', () => {
    renderPage();
    expect(screen.getAllByText('Aviso al administrador').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Stock bajo').length).toBeGreaterThan(0);
  });

  it('el detalle vive en la URL', () => {
    renderPage();
    fireEvent.click(screen.getByText('Recuperación de contraseña', { selector: 'p' }));
    expect(screen.getByTestId('search')).toHaveTextContent('id=00000000-0000-4000-8000-000000000002');
  });

  it('cargando muestra el esqueleto', () => {
    state.list = loading();
    state.list = { ...(state.list as object), isLoading: true };
    renderPage();
    expect(screen.queryByRole('grid')).toBeNull();
    expect(screen.queryByText('No hay correos con problemas')).toBeNull();
  });

  it('vacío sin filtros lo explica', () => {
    state.list = ok({ data: [], total: 0, limit: 10, offset: 0 }, { isLoading: false });
    renderPage();
    expect(screen.getByText('No hay correos con problemas')).toBeInTheDocument();
  });

  it('vacío con filtros dice «Sin resultados»', () => {
    state.list = ok({ data: [], total: 0, limit: 10, offset: 0 }, { isLoading: false });
    renderPage('/failed-emails?q=zzz');
    expect(screen.getByText('Sin resultados')).toBeInTheDocument();
  });

  it('un error de la API se muestra con «Reintentar»', () => {
    const refetch = vi.fn();
    state.list = { ...failed(refetch), isLoading: false };
    renderPage();
    expect(screen.getByText('No se pudo cargar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('como administrador general sin distribuidora pide elegir una y no consulta', () => {
    perms.needsDistributor = true;
    renderPage();
    expect(screen.getByText('Elegí una distribuidora')).toBeInTheDocument();
    expect(state.enabled.every((enabled) => enabled === false)).toBe(true);
  });
});
