import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { failed, loading, ok } from '../../../test/pageTest';
import type { CompanyStatusHistoryItem } from '../../../services/api/types';

const state = vi.hoisted(() => ({ query: undefined as unknown }));
vi.mock('../../../services/queries/platformConsole', () => ({ useCompanyStatusHistory: () => state.query }));

import { CompanyStatusTab } from './CompanyStatusTab';

const item = (over: Partial<CompanyStatusHistoryItem> = {}): CompanyStatusHistoryItem => ({
  id: 'h1',
  previousStatus: 'active',
  newStatus: 'suspended',
  reason: 'Falta de pago de noviembre',
  actor: { id: 'u-sa', name: 'Sol Superadmin' },
  createdAt: '2026-11-20T15:30:00.000Z',
  ...over,
});

const infinite = (pages: { items: CompanyStatusHistoryItem[]; total: number; offset?: number }[], over = {}) =>
  ok(
    { pages: pages.map((p) => ({ limit: 10, offset: 0, ...p })) },
    { hasNextPage: false, fetchNextPage: vi.fn(), isFetchingNextPage: false, ...over },
  );

afterEach(cleanup);

describe('línea de tiempo de estados de la empresa', () => {
  it('muestra anterior → nuevo, motivo, quién y cuándo; el más nuevo es el estado actual', () => {
    state.query = infinite([
      {
        items: [item(), item({ id: 'h0', previousStatus: 'trial', newStatus: 'active', reason: 'Terminó la prueba' })],
        total: 2,
      },
    ]);
    render(<CompanyStatusTab companyId="c1" />);
    expect(screen.getByText('Activa → Suspendida')).toBeInTheDocument();
    expect(screen.getByText('Motivo: Falta de pago de noviembre')).toBeInTheDocument();
    expect(screen.getAllByText('Por Sol Superadmin')).toHaveLength(2);
    expect(screen.getByText('En prueba → Activa')).toBeInTheDocument();
    expect(screen.getAllByText('Estado actual')).toHaveLength(1);
    expect(screen.getByText('2 de 2 cambios')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver cambios anteriores' })).not.toBeInTheDocument();
  });

  it('un cambio sin actor dice «Migración de datos»', () => {
    state.query = infinite([{ items: [item({ actor: { id: null, name: 'Migración' } })], total: 1 }]);
    render(<CompanyStatusTab companyId="c1" />);
    expect(screen.getByText('Migración de datos')).toBeInTheDocument();
    expect(screen.queryByText(/^Por /)).not.toBeInTheDocument();
  });

  it('está paginada: «Ver cambios anteriores» pide la página que sigue', () => {
    const fetchNextPage = vi.fn();
    state.query = infinite([{ items: [item()], total: 3 }], { hasNextPage: true, fetchNextPage });
    render(<CompanyStatusTab companyId="c1" />);
    expect(screen.getByText('1 de 3 cambios')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver cambios anteriores' }));
    expect(fetchNextPage).toHaveBeenCalled();
  });

  it('un estado de facturación anterior (reconciliación de datos viejos) también tiene etiqueta', () => {
    state.query = infinite([{ items: [item({ previousStatus: 'past_due', newStatus: 'active' })], total: 1 }]);
    render(<CompanyStatusTab companyId="c1" />);
    expect(screen.getByText('Con deuda → Activa')).toBeInTheDocument();
  });

  it('cargando, vacío y error con «Reintentar»', () => {
    state.query = loading();
    const { unmount } = render(<CompanyStatusTab companyId="c1" />);
    expect(screen.getByRole('status')).toHaveTextContent('Cargando el historial de estados');
    unmount();
    state.query = infinite([{ items: [], total: 0 }]);
    const second = render(<CompanyStatusTab companyId="c1" />);
    expect(screen.getByText('Sin cambios de estado')).toBeInTheDocument();
    second.unmount();
    const refetch = vi.fn();
    state.query = failed(refetch);
    render(<CompanyStatusTab companyId="c1" />);
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/ }));
    expect(refetch).toHaveBeenCalled();
  });
});
