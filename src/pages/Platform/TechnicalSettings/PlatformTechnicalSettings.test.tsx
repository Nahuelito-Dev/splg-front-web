import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render as renderRaw, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/api/errors';
import { failed, loading, mutation, ok, renderPage } from '../../../test/pageTest';
import { companyItem } from '../../../test/platformFixtures';
import { settingException, technicalSetting } from '../../../test/technicalSettingFixtures';

const state = vi.hoisted(() => ({ settings: undefined as unknown, save: undefined as unknown }));
vi.mock('../../../services/queries/technicalSettings', () => ({
  useTechnicalSettings: () => state.settings,
  useSetTechnicalSetting: () => state.save,
}));
vi.mock('../../../services/queries/platformConsole', () => ({
  useAllPlatformCompanies: () => ({
    companies: [companyItem({ id: 'c1', name: 'Nahuel Gas' }), companyItem({ id: 'c2', name: 'Gas Sur' })],
    total: 2,
    loading: false,
    error: null,
  }),
}));
vi.mock('../../../utils/notifications', () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

import { PlatformTechnicalSettings } from './PlatformTechnicalSettings';
import { TechnicalSettingModal } from './TechnicalSettingModal';

const LABEL = 'Cada cuánto se reintenta el despacho';
const render = () => renderPage(<PlatformTechnicalSettings />, { url: '/platform/technical-settings' });
const save = () => state.save as ReturnType<typeof mutation>;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const fill = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  state.settings = ok({ items: [technicalSetting({ exceptions: [settingException()] })] });
  state.save = mutation();
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Ajustes técnicos (plataforma)', () => {
  it('muestra el valor que rige, de dónde sale y las empresas con uno propio', () => {
    render();
    expect(screen.getByRole('heading', { name: 'Tareas programadas' })).toBeInTheDocument();
    expect(screen.getByText('1 minuto')).toBeInTheDocument();
    expect(screen.getByText('De fábrica')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Volver al valor de fábrica/ })).not.toBeInTheDocument();
    const own = screen.getByRole('list', { name: `Empresas con valor propio: ${LABEL}` });
    expect(own).toHaveTextContent('Nahuel Gas: 30 segundos');
    expect(own).toHaveTextContent('Ana · Hora pico');
  });

  it('cambia el valor general con motivo, en la unidad de la API', async () => {
    render();
    fireEvent.click(button(`Cambiar el valor general: ${LABEL}`));
    expect(screen.getByText(/La empresa con valor propio no cambia/)).toBeInTheDocument();
    fill(/^Valor/, '2');
    fill(/^Motivo/, '  Baja la carga  ');
    fireEvent.click(button('Guardar'));
    await waitFor(() => expect(save().mutate).toHaveBeenCalled());
    expect(save().mutate.mock.calls[0]?.[0]).toEqual({
      key: 'scheduled_tasks.dispatchRetrySeconds',
      companyId: undefined,
      body: { value: 120, reason: 'Baja la carga' },
    });
  });

  it('un valor fuera de rango o sin motivo no se manda y dice por qué', async () => {
    render();
    fireEvent.click(button(`Cambiar el valor general: ${LABEL}`));
    fill(/^Valor/, '6');
    fireEvent.click(button('Guardar'));
    expect(await screen.findByText('No puede superar 5 minutos')).toBeInTheDocument();
    expect(screen.getByText(/al menos 5 caracteres/)).toBeInTheDocument();
    expect(save().mutate).not.toHaveBeenCalled();
  });

  it('agrega un valor propio sólo a empresas que no lo tienen', async () => {
    render();
    fireEvent.click(button(`Agregar un valor propio para una empresa: ${LABEL}`));
    const company = screen.getByRole('combobox', { name: /^Empresa/ });
    expect(within(company).queryByRole('option', { name: /Nahuel Gas/ })).not.toBeInTheDocument();
    fireEvent.change(company, { target: { value: 'c2' } });
    fill(/^Motivo/, 'Muchos pedidos');
    fireEvent.click(button('Guardar'));
    await waitFor(() => expect(save().mutate).toHaveBeenCalled());
    expect(save().mutate.mock.calls[0]?.[0]).toMatchObject({ companyId: 'c2', body: { value: 60 } });
  });

  it('quitar el valor de una empresa manda null con el motivo', async () => {
    render();
    fireEvent.click(button('Quitar el valor propio de Nahuel Gas'));
    expect(screen.getByText('Le vuelve a regir el valor general: 1 minuto.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Valor/)).not.toBeInTheDocument();
    fill(/^Motivo/, 'Ya no hace falta');
    fireEvent.click(button('Quitar'));
    await waitFor(() => expect(save().mutate).toHaveBeenCalled());
    expect(save().mutate.mock.calls[0]?.[0]).toMatchObject({
      companyId: 'c1',
      body: { value: null, reason: 'Ya no hace falta' },
    });
  });

  it('con un valor general fijado se puede volver al de fábrica', () => {
    state.settings = ok({
      items: [technicalSetting({ globalValue: 30, globalChange: { ...settingException(), reason: 'Prueba' } })],
    });
    render();
    expect(screen.getByText('De fábrica: 1 minuto')).toBeInTheDocument();
    fireEvent.click(button(`Volver al valor de fábrica: ${LABEL}`));
    expect(screen.getByText('Rige 1 minuto para todas las empresas.')).toBeInTheDocument();
  });

  it('si la API rechaza, el mensaje queda en el diálogo', async () => {
    render();
    fireEvent.click(button('Cambiar el valor de Nahuel Gas'));
    fill(/^Motivo/, 'Hora pico');
    fireEvent.click(button('Guardar'));
    await waitFor(() => expect(save().mutate).toHaveBeenCalled());
    const { onError } = save().mutate.mock.calls[0]?.[1] as { onError: (e: Error) => void };
    act(() => onError(new ApiError(404, ['La empresa no existe'])));
    expect(screen.getByRole('alert')).toHaveTextContent('La empresa no existe');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('avisa si otra persona cambió el valor con el diálogo abierto, sin pisar lo tipeado', () => {
    const setting = technicalSetting();
    const modal = (latest = setting) => (
      <TechnicalSettingModal
        change={{ setting, scope: { kind: 'general' }, clear: false }}
        latest={latest}
        onClose={vi.fn()}
      />
    );
    const { rerender } = renderRaw(modal());
    fill(/^Valor/, '3');
    expect(screen.queryByText(/Otra persona cambió/)).not.toBeInTheDocument();
    rerender(modal(technicalSetting({ globalValue: 90 })));
    expect(screen.getByText(/ahora rige 90 segundos/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Valor/)).toHaveValue(3);
  });

  it('cargando, error con reintento y vacío', () => {
    state.settings = loading();
    render();
    expect(screen.getByText(/Cargando los ajustes técnicos/)).toBeInTheDocument();
    cleanup();
    const refetch = vi.fn();
    state.settings = failed(refetch);
    render();
    fireEvent.click(button(/Reintentar/));
    expect(refetch).toHaveBeenCalled();
    cleanup();
    state.settings = ok({ items: [] });
    render();
    expect(screen.getByText('No hay ajustes técnicos')).toBeInTheDocument();
  });
});
