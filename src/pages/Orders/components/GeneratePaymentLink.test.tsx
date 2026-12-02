import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/api/errors';
import { mutation } from '../../../test/pageTest';
import { CHECKOUT_ERROR_MESSAGE } from './paymentCheckout';
import { GeneratePaymentLink } from './GeneratePaymentLink';

const state = vi.hoisted(() => ({ allowed: true, checkout: undefined as unknown }));
vi.mock('../../../hooks', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  usePermiso: (code: string) => ({ allowed: state.allowed && code === 'pedidos.gestionar', known: true }),
}));
vi.mock('../../../services/queries/orders', () => ({ useCreatePaymentCheckout: () => state.checkout }));
vi.mock('../../../utils/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

type Call = (id: string, opts: { onSuccess: (r: unknown) => void; onError: (e: unknown) => void }) => void;
const mutate = () =>
  (state.checkout as ReturnType<typeof mutation>).mutate as unknown as ReturnType<
    typeof vi.fn<[string, Parameters<Call>[1]]>
  >;

const RESULT = {
  orderId: 'o-1',
  chargeKind: 'balance',
  amount: '17600.00',
  paymentUrl: 'https://mp.test/pref/1',
  expiresAt: '2026-12-01T18:00:00Z',
  reused: false,
};

beforeEach(() => {
  state.checkout = mutation();
});
afterEach(() => {
  cleanup();
  state.allowed = true;
});

describe('GeneratePaymentLink', () => {
  it('sin el permiso pedidos.gestionar no se muestra', () => {
    state.allowed = false;
    const { container } = render(<GeneratePaymentLink orderId="o-1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('pide el enlace del pedido y muestra lo que cobra, el importe del back y el enlace', () => {
    render(<GeneratePaymentLink orderId="o-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generar enlace de pago' }));
    expect(mutate()).toHaveBeenCalledWith('o-1', expect.anything());
    mutate().mock.calls[0][1].onSuccess(RESULT);
    return screen.findByText('Saldo').then(() => {
      expect(screen.getByText(/17\.600/)).toBeInTheDocument();
      expect(screen.getByText('https://mp.test/pref/1')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Copiar enlace/ })).toBeInTheDocument();
    });
  });

  it('copiar el enlace usa el portapapeles', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<GeneratePaymentLink orderId="o-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generar enlace de pago' }));
    mutate().mock.calls[0][1].onSuccess(RESULT);
    fireEvent.click(await screen.findByRole('button', { name: /Copiar enlace/ }));
    expect(writeText).toHaveBeenCalledWith('https://mp.test/pref/1');
  });

  it('avisa cuando ya había un enlace vigente', async () => {
    render(<GeneratePaymentLink orderId="o-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generar enlace de pago' }));
    mutate().mock.calls[0][1].onSuccess({ ...RESULT, chargeKind: 'deposit', reused: true });
    expect(await screen.findByText(/ya había uno vigente/)).toBeInTheDocument();
    expect(screen.getByText('Seña')).toBeInTheDocument();
  });

  it.each(Object.keys(CHECKOUT_ERROR_MESSAGE))('un 409 %s se muestra y no se toma por éxito', async (code) => {
    render(<GeneratePaymentLink orderId="o-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generar enlace de pago' }));
    mutate().mock.calls[0][1].onError(new ApiError(409, ['mensaje crudo'], code));
    expect(await screen.findByRole('alert')).toHaveTextContent(CHECKOUT_ERROR_MESSAGE[code]);
    expect(screen.queryByText(/Copiar enlace/)).not.toBeInTheDocument();
  });

  it('un error sin code conocido muestra el mensaje del back', async () => {
    render(<GeneratePaymentLink orderId="o-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generar enlace de pago' }));
    mutate().mock.calls[0][1].onError(new ApiError(500, ['Falló todo'], null));
    expect(await screen.findByRole('alert')).toHaveTextContent('Falló todo');
  });

  it('un error posterior borra el enlace anterior', async () => {
    render(<GeneratePaymentLink orderId="o-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generar enlace de pago' }));
    mutate().mock.calls[0][1].onSuccess(RESULT);
    await screen.findByText('https://mp.test/pref/1');
    fireEvent.click(screen.getByRole('button', { name: 'Generar enlace de pago' }));
    mutate().mock.calls[1][1].onError(new ApiError(409, ['x'], 'ORDER_ALREADY_PAID'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('https://mp.test/pref/1')).not.toBeInTheDocument();
  });
});
