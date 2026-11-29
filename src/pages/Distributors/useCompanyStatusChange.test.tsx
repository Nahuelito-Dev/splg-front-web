import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { companyItem } from '../../test/platformFixtures';

const api = vi.hoisted(() => ({ changeCompanyStatus: vi.fn() }));
vi.mock('../../services/api/platformConsole', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  changeCompanyStatus: api.changeCompanyStatus,
}));
const notifySuccess = vi.hoisted(() => vi.fn());
vi.mock('../../utils/notifications', () => ({ notify: { success: notifySuccess, error: vi.fn() } }));

import { useCompanyStatusChange } from './useCompanyStatusChange';
import type { ManagedStatus } from './companyStatus';

const company = companyItem({ subscriptionStatus: 'active' });
const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });

const Host = ({ target = 'suspended' as ManagedStatus }) => {
  const { request, dialog } = useCompanyStatusChange();
  return (
    <>
      <button onClick={() => request(company, target)}>abrir</button>
      {dialog}
    </>
  );
};

const open = (target: ManagedStatus = 'suspended') => {
  render(
    <QueryClientProvider client={queryClient}>
      <Host target={target} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('abrir'));
};

const reply = (status: number, data: unknown) => {
  const error = new AxiosError('fallo');
  error.response = { status, data, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } };
  return error;
};

const write = (text: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
const confirm = () => {
  const button = screen.getByRole('button', { name: 'Suspender' });
  fireEvent.mouseDown(button);
  fireEvent.click(button);
};

beforeEach(() => {
  api.changeCompanyStatus.mockReset();
  notifySuccess.mockReset();
});
afterEach(cleanup);

describe('diálogo de cambio de estado de una empresa', () => {
  it('pide el motivo: sin él, con 4 caracteres o con 501, no manda nada', () => {
    open();
    confirm();
    expect(screen.getByText('Escribí el motivo')).toBeInTheDocument();
    write('  abcd ');
    confirm();
    expect(screen.getByText(/al menos 5 caracteres/)).toBeInTheDocument();
    write('a'.repeat(501));
    confirm();
    expect(screen.getByText(/hasta 500 caracteres/)).toBeInTheDocument();
    expect(api.changeCompanyStatus).not.toHaveBeenCalled();
  });

  it('muestra el contador de caracteres del motivo (sin los espacios de las puntas)', () => {
    open();
    write('  Falta de pago  ');
    expect(screen.getByText('13/500')).toBeInTheDocument();
  });

  it('con un motivo válido manda estado y motivo recortado, avisa y cierra', async () => {
    api.changeCompanyStatus.mockResolvedValue({ status: 'suspended' });
    open();
    write('  Falta de pago de noviembre ');
    confirm();
    await waitFor(() =>
      expect(api.changeCompanyStatus).toHaveBeenCalledWith('c-demo', {
        status: 'suspended',
        reason: 'Falta de pago de noviembre',
      }),
    );
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Empresa suspendida'));
    await waitFor(() => expect(screen.queryByRole('textbox')).not.toBeInTheDocument());
  });

  it('reactivar y pasar a prueba usan su texto y su estado', async () => {
    api.changeCompanyStatus.mockResolvedValue({ status: 'trial' });
    open('trial');
    expect(screen.getByRole('button', { name: 'Pasar a prueba' })).toBeInTheDocument();
    write('Arranca el período de prueba');
    fireEvent.click(screen.getByRole('button', { name: 'Pasar a prueba' }));
    await waitFor(() =>
      expect(api.changeCompanyStatus).toHaveBeenCalledWith('c-demo', {
        status: 'trial',
        reason: 'Arranca el período de prueba',
      }),
    );
  });

  it.each([
    ['COMPANY_STATUS_UNCHANGED', 'La empresa ya estaba en ese estado'],
    ['COMPANY_STATUS_TRANSITION_INVALID', 'Ese cambio de estado no está permitido'],
    ['COMPANY_STATUS_NOT_MANAGEABLE', 'lo maneja la facturación'],
    ['PLATFORM_COMPANY_CANNOT_BE_SUSPENDED', 'La empresa propia de la plataforma no se puede suspender'],
  ])('el 409 %s se muestra en castellano y el diálogo sigue abierto (no se asume éxito)', async (code, text) => {
    api.changeCompanyStatus.mockRejectedValue(reply(409, { message: 'Conflict in english', code, statusCode: 409 }));
    open();
    write('Motivo suficiente');
    confirm();
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.queryByRole('alert')).not.toHaveTextContent('Conflict in english');
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('el 503 COMPANY_STATUS_CACHE_UNAVAILABLE dice que se pruebe de nuevo y el diálogo queda abierto', async () => {
    api.changeCompanyStatus.mockRejectedValue(
      reply(503, { message: 'Cache unavailable', code: 'COMPANY_STATUS_CACHE_UNAVAILABLE', statusCode: 503 }),
    );
    open();
    write('Motivo suficiente');
    confirm();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo aplicar el cambio ahora, probá de nuevo en un momento',
    );
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('un 404 muestra el mensaje de la API; al editar el motivo el error se va', async () => {
    api.changeCompanyStatus.mockRejectedValue(
      reply(404, { message: 'La empresa no existe', code: 'COMPANY_NOT_FOUND', statusCode: 404 }),
    );
    open();
    write('Motivo suficiente');
    confirm();
    expect(await screen.findByRole('alert')).toHaveTextContent('La empresa no existe');
    write('Motivo suficiente otra vez');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('«Volver» cierra sin mandar nada', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    await waitFor(() => expect(screen.queryByRole('textbox')).not.toBeInTheDocument());
    expect(api.changeCompanyStatus).not.toHaveBeenCalled();
  });
});
