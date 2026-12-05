import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/api/errors';
import { failed, loading, mutation, ok } from '../../../test/pageTest';

const state = vi.hoisted(() => ({
  templates: undefined as unknown,
  params: undefined as unknown,
  preview: undefined as unknown,
  create: undefined as unknown as ReturnType<typeof mutation>,
  update: undefined as unknown as ReturnType<typeof mutation>,
  remove: undefined as unknown as ReturnType<typeof mutation>,
  confirm: vi.fn(),
}));
vi.mock('../../../services/queries/onboarding', () => ({
  usePlatformTemplates: (params: unknown) => {
    state.params = params;
    return state.templates;
  },
  usePlatformTemplatePreview: () => state.preview,
  useCreatePlatformTemplate: () => state.create,
  useUpdatePlatformTemplate: () => state.update,
  useDeletePlatformTemplate: () => state.remove,
}));
vi.mock('../../../utils/notifications', () => ({
  confirm: (options: unknown) => state.confirm(options) as Promise<boolean>,
  notify: { success: vi.fn(), error: vi.fn() },
}));

import { PlatformTemplates } from './PlatformTemplates';

const template = (over: object = {}) => ({
  templateId: 't-1',
  kind: 'catalog',
  name: 'Catálogo base',
  region: 'Posadas',
  version: 3,
  itemCount: 2,
  payload: { items: [{ type: 'Garrafa 10 kg', weight: 10, price: 15000 }] },
  isActive: true,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-02T10:00:00Z',
  ...over,
});

const draw = () =>
  render(
    <MemoryRouter>
      <PlatformTemplates />
    </MemoryRouter>,
  );

beforeEach(() => {
  state.templates = ok({
    data: [template(), template({ templateId: 't-2', name: 'Vieja', isActive: false })],
    total: 2,
  });
  state.preview = loading();
  state.create = mutation();
  state.update = mutation();
  state.remove = mutation();
  state.confirm.mockReset().mockResolvedValue(true);
});
afterEach(cleanup);

describe('PlatformTemplates', () => {
  it('estados: cargando, error con reintento y vacío con el alta a mano', () => {
    state.templates = loading();
    let view = draw();
    expect(screen.getByRole('status', { name: 'Cargando las plantillas' })).toBeInTheDocument();
    view.unmount();

    const refetch = vi.fn();
    state.templates = failed(refetch);
    view = draw();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
    view.unmount();

    state.templates = ok({ data: [], total: 0 });
    draw();
    expect(screen.getByText('Todavía no hay plantillas')).toBeInTheDocument();
  });

  it('lista activas e inactivas con su tipo, cantidad y versión, y filtra por tipo', () => {
    draw();
    const list = screen.getByRole('list', { name: 'Plantillas' });
    expect(within(list).getByText('Catálogo base')).toBeInTheDocument();
    expect(within(list).getAllByText(/Catálogo · 2 productos · Posadas · versión 3/)).toHaveLength(2);
    expect(within(list).getByText('Inactiva')).toBeInTheDocument();
    expect(state.params).toMatchObject({ includeInactive: true, kind: undefined, offset: 0 });

    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'coverage_zones' } });
    expect(state.params).toMatchObject({ kind: 'coverage_zones', offset: 0 });
  });

  it('alta: manda el contenido como objeto y deja a la vista los errores del back', async () => {
    draw();
    fireEvent.click(screen.getAllByRole('button', { name: 'Nueva plantilla' })[0]);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Nombre/), { target: { value: 'Catálogo nuevo' } });
    fireEvent.change(within(dialog).getByLabelText(/Contenido/), {
      target: { value: '{"items":[{"type":"A","weight":10,"price":0}]}' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear plantilla' }));
    await waitFor(() => expect(state.create.mutate).toHaveBeenCalledTimes(1));
    const [body, handlers] = state.create.mutate.mock.calls[0] as [unknown, { onError: (error: unknown) => void }];
    expect(body).toEqual({
      kind: 'catalog',
      name: 'Catálogo nuevo',
      region: null,
      isActive: true,
      payload: { items: [{ type: 'A', weight: 10, price: 0 }] },
    });
    handlers.onError(new ApiError(400, ['payload.items[0].price: price debe ser mayor que 0'], 'TEMPLATE_INVALID'));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('payload.items[0].price');
  });

  it('alta: un contenido que no es JSON no sale del panel', async () => {
    draw();
    fireEvent.click(screen.getAllByRole('button', { name: 'Nueva plantilla' })[0]);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Nombre/), { target: { value: 'Catálogo nuevo' } });
    fireEvent.change(within(dialog).getByLabelText(/Contenido/), { target: { value: '{mal' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear plantilla' }));
    expect(await within(dialog).findByText('Tiene que ser un objeto JSON válido')).toBeInTheDocument();
    expect(state.create.mutate).not.toHaveBeenCalled();
  });

  it('edición: arranca con los datos de la plantilla y el PATCH no manda el tipo', async () => {
    draw();
    fireEvent.click(screen.getAllByRole('button', { name: /Editar/ })[0]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/Nombre/)).toHaveValue('Catálogo base');
    expect(within(dialog).getByLabelText(/Tipo/)).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(/Región/), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(state.update.mutate).toHaveBeenCalledTimes(1));
    expect(state.update.mutate.mock.calls[0][0]).toEqual({
      id: 't-1',
      body: {
        name: 'Catálogo base',
        region: null,
        isActive: true,
        payload: { items: [{ type: 'Garrafa 10 kg', weight: 10, price: 15000 }] },
      },
    });
  });

  it('la baja pide confirmación y explica que no cambia a las empresas', async () => {
    state.confirm.mockResolvedValueOnce(false);
    draw();
    const openMenu = () => fireEvent.click(screen.getAllByRole('button', { name: /Más acciones/ })[0]);
    openMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: /Dar de baja/ }));
    await waitFor(() => expect(state.confirm).toHaveBeenCalledTimes(1));
    const [options] = state.confirm.mock.calls[0] as [{ text: string }];
    expect(options).toMatchObject({ danger: true, confirmText: 'Dar de baja' });
    expect(options.text).toMatch(/no cambian/);
    expect(state.remove.mutate).not.toHaveBeenCalled();

    openMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: /Dar de baja/ }));
    await waitFor(() => expect(state.remove.mutate).toHaveBeenCalledWith('t-1', expect.anything()));
  });

  it('la vista previa muestra lo que el alta crearía', async () => {
    state.preview = ok({
      templateId: 't-1',
      kind: 'catalog',
      name: 'Catálogo base',
      version: 3,
      products: [{ type: 'Garrafa 10 kg', weight: 10, price: '15000.00', containerPrice: null, description: null }],
      zones: [],
      processes: [],
    });
    draw();
    fireEvent.click(screen.getAllByRole('button', { name: /Ver/ })[0]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('table', { name: 'Productos que se crean' })).toBeInTheDocument();
    expect(within(dialog).getByText('Garrafa 10 kg')).toBeInTheDocument();
  });
});
