import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failed, loading, ok, renderPage } from '../../../test/pageTest';

const state = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../../services/queries/platformIntegrations', () => ({
  useCompanyIntegrations: (id: unknown) => state.query(id) as unknown,
}));

import { CompanyIntegrationsTab } from './CompanyIntegrationsTab';

const mercadopago = (over: Record<string, unknown> = {}) => ({
  configured: true,
  credentialStatus: 'ok',
  verifiedAt: '2026-12-10T12:00:00.000Z',
  lastWebhookAt: '2026-12-12T09:00:00.000Z',
  lastWebhookOutcome: 'ok',
  recentErrors: [],
  ...over,
});

const data = (over: Record<string, unknown> = {}) => ({
  distributorId: 'c1',
  mercadopago: mercadopago(),
  usage: [
    { integration: 'mercadopago', label: 'Mercado Pago', calls24h: 120, errors24h: 3, rejected24h: 0 },
    { integration: 'fcm', label: 'Notificaciones push', calls24h: 40, errors24h: 0, rejected24h: 2 },
  ],
  ...over,
});

const render = () => renderPage(<CompanyIntegrationsTab companyId="c1" />, { url: '/distributors/c1' });

beforeEach(() => state.query.mockReturnValue(ok(data())));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Ficha de la empresa: Integraciones', () => {
  it('pide las integraciones de esa empresa', () => {
    render();
    expect(state.query).toHaveBeenCalledWith('c1');
  });

  it('Mercado Pago configurado: credencial, verificada, último aviso y su resultado, sin errores', () => {
    render();
    expect(screen.getByText('Credencial aceptada')).toBeInTheDocument();
    expect(screen.getByText('Correcto')).toBeInTheDocument();
    expect(screen.getByText('Sin errores recientes.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('credencial rechazada: avisa que es sólo de esa empresa y lista sus errores recientes', () => {
    state.query.mockReturnValue(
      ok(
        data({
          mercadopago: mercadopago({
            credentialStatus: 'rejected',
            lastWebhookOutcome: 'invalid_signature',
            recentErrors: [
              {
                eventId: 'e1',
                operation: 'payment_get',
                outcome: 'error',
                httpStatus: 401,
                durationMs: 300,
                error: 'Credencial inválida',
                createdAt: '2026-12-12T08:00:00.000Z',
              },
            ],
          }),
        }),
      ),
    );
    render();
    expect(screen.getByText('Credencial rechazada')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('no afecta a las demás empresas');
    expect(screen.getByText('Firma inválida')).toBeInTheDocument();
    const errors = screen.getByRole('region', { name: 'Errores recientes' });
    expect(within(errors).getByText('Consultar un pago')).toBeInTheDocument();
    expect(within(errors).getByText('Credencial inválida')).toBeInTheDocument();
    expect(errors).toHaveTextContent('HTTP 401');
  });

  it('sin cuenta de Mercado Pago lo dice y no muestra credenciales', () => {
    state.query.mockReturnValue(
      ok(
        data({ mercadopago: mercadopago({ configured: false, credentialStatus: 'not_configured', verifiedAt: null }) }),
      ),
    );
    render();
    expect(screen.getByText('Sin cuenta propia')).toBeInTheDocument();
    expect(screen.getByText('Sin configurar')).toBeInTheDocument();
    expect(screen.queryByText('Verificada')).not.toBeInTheDocument();
  });

  it('el uso de cada servicio enlaza a su ficha y marca las credenciales rechazadas', () => {
    render();
    expect(screen.getByRole('link', { name: 'Notificaciones push' })).toHaveAttribute(
      'href',
      '/platform/monitoring/integrations/fcm',
    );
    expect(screen.getByText(/120 llamadas · 3 con error/)).toBeInTheDocument();
    expect(screen.getByText(/2 credenciales rechazadas/)).toBeInTheDocument();
  });

  it('sin uso muestra el vacío; carga y error con reintento', () => {
    state.query.mockReturnValue(ok(data({ usage: [] })));
    render();
    expect(screen.getByText('Sin uso')).toBeInTheDocument();
    cleanup();
    state.query.mockReturnValue(loading());
    render();
    expect(screen.getByText('Cargando las integraciones…')).toBeInTheDocument();
    cleanup();
    const refetch = vi.fn();
    state.query.mockReturnValue(failed(refetch));
    render();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
  });
});
