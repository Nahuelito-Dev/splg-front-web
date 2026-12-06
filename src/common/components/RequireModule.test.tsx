import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorState } from './ui';

const state = vi.hoisted(() => ({
  context: 'company:uid-1' as string | null,
  mode: 'company' as string,
  query: { data: undefined as unknown, isPending: false, errorUpdatedAt: 0 },
}));
vi.mock('../../services/queries/companyContext', () => ({ useCompanyContext: () => state.context }));
const gate = vi.hoisted(() => ({ ready: true, off: false }));
vi.mock('../../services/queries/modules', () => ({
  useCompanyModules: () => state.query,
  useModuleGate: () => gate,
}));
vi.mock('../../hooks', () => ({ usePermissions: () => ({ mode: state.mode }) }));

import { IfModule, RequireModule } from './RequireModule';

const MODULES = [
  { key: 'document_reading', label: 'Lector de documentos', enabled: false, effective: false },
  { key: 'repurchase', label: 'Recompra anticipada', enabled: true, effective: true },
];

const renderRoute = (url = '/document-readings') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/home" element={<p>Tablero</p>} />
        <Route path="/support" element={<p>Ayuda</p>} />
        <Route element={<RequireModule module="document_reading" />}>
          <Route path="/document-readings" element={<p>Pantalla del lector</p>} />
        </Route>
        <Route element={<RequireModule module="repurchase" />}>
          <Route path="/customers/repurchase" element={<p>Pantalla de recompra</p>} />
        </Route>
        <Route element={<RequireModule module="whatsapp" />}>
          <Route path="/whatsapp" element={<p>Pantalla de WhatsApp</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  state.context = 'company:uid-1';
  state.mode = 'company';
  state.query = { data: undefined, isPending: false, errorUpdatedAt: 0 };
});

describe('RequireModule', () => {
  it('por URL a un módulo que la plataforma no le habilitó: «No disponible» con su nombre, sin montar la pantalla', () => {
    state.query = { data: MODULES, isPending: false, errorUpdatedAt: 0 };
    renderRoute();
    expect(screen.getByText('No disponible')).toBeInTheDocument();
    expect(screen.getByText(/«Lector de documentos» no está disponible/)).toBeInTheDocument();
    expect(screen.queryByText('Pantalla del lector')).not.toBeInTheDocument();
    // A la distribuidora no se le habla de módulos ni de planes: sólo de qué hace cada función.
    expect(document.body.textContent).not.toMatch(/\bplan\b|m[óo]dulo|habilitad/i);
  });

  it('ofrece volver al tablero y consultar a la plataforma por Ayuda', () => {
    state.query = { data: MODULES, isPending: false, errorUpdatedAt: 0 };
    renderRoute();
    fireEvent.click(screen.getByRole('button', { name: 'Consultar por Ayuda' }));
    expect(screen.getByText('Ayuda')).toBeInTheDocument();
  });

  it('en modo soporte no ofrece el chat (es de la empresa), sólo volver', () => {
    state.mode = 'support';
    state.query = { data: MODULES, isPending: false, errorUpdatedAt: 0 };
    renderRoute();
    expect(screen.queryByRole('button', { name: 'Consultar por Ayuda' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ir al tablero' }));
    expect(screen.getByText('Tablero')).toBeInTheDocument();
  });

  it('con el módulo habilitado se ve la pantalla', () => {
    state.query = { data: MODULES, isPending: false, errorUpdatedAt: 0 };
    renderRoute('/customers/repurchase');
    expect(screen.getByText('Pantalla de recompra')).toBeInTheDocument();
  });

  it('un módulo que el catálogo de la API no trae es núcleo: no se bloquea', () => {
    state.query = { data: MODULES, isPending: false, errorUpdatedAt: 0 };
    renderRoute('/whatsapp');
    expect(screen.getByText('Pantalla de WhatsApp')).toBeInTheDocument();
  });

  it('mientras no se sabe, espera sin montar la pantalla (que pediría y recibiría 403)', () => {
    state.query = { data: undefined, isPending: true, errorUpdatedAt: 0 };
    renderRoute();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('Pantalla del lector')).not.toBeInTheDocument();
  });

  it('si no se pudieron leer los módulos deja pasar: el back decide', () => {
    state.query = { data: undefined, isPending: false, errorUpdatedAt: 0 };
    renderRoute();
    expect(screen.getByText('Pantalla del lector')).toBeInTheDocument();
  });

  it('si ya falló y vuelve a pedir (sin datos, otra vez «pending»), no vuelve a esperar: deja la pantalla montada', () => {
    state.query = { data: undefined, isPending: true, errorUpdatedAt: 1_700_000_000_000 };
    renderRoute();
    expect(screen.getByText('Pantalla del lector')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('en la plataforma (sin empresa) no decide: lo hace RequireCompanyScope', () => {
    state.context = null;
    renderRoute();
    expect(screen.getByText('Pantalla del lector')).toBeInTheDocument();
  });

  it('al habilitarse de nuevo, la pantalla vuelve sin recargar', () => {
    state.query = { data: MODULES, isPending: false, errorUpdatedAt: 0 };
    const { rerender } = renderRoute();
    expect(screen.getByText('No disponible')).toBeInTheDocument();
    state.query = { data: MODULES.map((m) => ({ ...m, enabled: true })), isPending: false, errorUpdatedAt: 0 };
    rerender(
      <MemoryRouter initialEntries={['/document-readings']}>
        <Routes>
          <Route element={<RequireModule module="document_reading" />}>
            <Route path="/document-readings" element={<p>Pantalla del lector</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Pantalla del lector')).toBeInTheDocument();
  });
});

describe('ErrorState con 403 MODULE_DISABLED', () => {
  it('una pantalla abierta cuando la plataforma apaga el módulo muestra «No disponible», sin «Reintentar»', () => {
    const error = new AxiosError('fallo');
    error.response = {
      status: 403,
      data: { message: 'La función no está habilitada', code: 'MODULE_DISABLED' },
      statusText: '',
      headers: {},
      config: { headers: new AxiosHeaders() },
    };
    render(<ErrorState error={error} onRetry={vi.fn()} />);
    expect(screen.getByText('No disponible')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\bplan\b|m[óo]dulo|habilitad/i);
  });
});

describe('IfModule (lo de un módulo dentro de una pantalla del núcleo)', () => {
  const Card = vi.fn(() => <p>Tarjeta del planificador</p>);
  const draw = () =>
    render(
      <IfModule module="fleet_planner">
        <Card />
      </IfModule>,
    );

  afterEach(() => {
    gate.ready = true;
    gate.off = false;
    Card.mockClear();
  });

  it('apagado: la tarjeta no se monta, así que ni pide sus datos ni muestra un error', () => {
    gate.ready = false;
    gate.off = true;
    draw();
    expect(screen.queryByText('Tarjeta del planificador')).not.toBeInTheDocument();
    expect(Card).not.toHaveBeenCalled();
  });

  it('mientras no se sabe tampoco se monta (no aparece un 403 que enseguida se va)', () => {
    gate.ready = false;
    draw();
    expect(Card).not.toHaveBeenCalled();
  });

  it('habilitado: se ve', () => {
    draw();
    expect(screen.getByText('Tarjeta del planificador')).toBeInTheDocument();
  });
});
