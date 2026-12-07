import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ApiError } from '../../../services/api/errors';
import { failed, loading, mutation, ok } from '../../../test/pageTest';

const limits = { maxDrivers: 3, maxAdmins: 2, maxOrdersMonth: 300, documentReadingUsdMonth: 5 };
const OPTIONS = {
  plans: [
    { code: 'trial', name: 'Prueba', trialDays: 30, limits, modules: ['chat'] },
    { code: 'basic', name: 'Básico', trialDays: null, limits, modules: [] },
  ],
  modules: [
    { key: 'chat', label: 'Mensajes' },
    { key: 'express', label: 'Compra express' },
  ],
};
const TEMPLATE = {
  templateId: 'c-1',
  kind: 'catalog',
  name: 'Catálogo base',
  region: 'Posadas',
  version: 2,
  itemCount: 3,
  isActive: true,
};

const state = vi.hoisted(() => ({
  options: undefined as unknown,
  templates: undefined as unknown,
  history: undefined as unknown,
  validate: undefined as unknown as { mutateAsync: Mock<[unknown], Promise<unknown>>; isPending: boolean },
  create: undefined as unknown as ReturnType<typeof mutation> & { isError: boolean },
}));
vi.mock('../../../services/queries/onboarding', () => ({
  useOnboardingOptions: () => state.options,
  useOfferedTemplates: () => state.templates,
  usePlatformTemplatePreview: () => ({ data: undefined, error: null, isPending: true, refetch: vi.fn() }),
  useOnboardingHistory: () => state.history,
  useValidateOnboarding: () => state.validate,
  useCreateOnboarding: () => state.create,
}));
const leadDraft = vi.hoisted(() => ({ error: null as unknown }));
vi.mock('../../../services/queries/leads', () => ({
  useLeadDraft: () => ({ data: undefined, error: leadDraft.error, refetch: vi.fn() }),
}));

import { OnboardingWizard } from './OnboardingWizard';

const draw = () =>
  render(
    <MemoryRouter>
      <OnboardingWizard />
    </MemoryRouter>,
  );

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
const onStep = (title: string) => screen.findByRole('heading', { name: title, level: 2 });

/** Recorre el asistente hasta «Confirmar» con lo mínimo. */
const toConfirm = async () => {
  type(/Nombre de la empresa/, 'Gas del Sur');
  next();
  await onStep('Primer administrador');
  type(/Nombre completo/, 'Ana Pérez');
  type(/^Correo/, 'ana@gasdelsur.com');
  next();
  await onStep('Plan');
  fireEvent.click(screen.getByRole('radio', { name: /Prueba/ }));
  next();
  await onStep('Catálogo y zonas');
  next();
  await onStep('Apariencia');
  next();
  await onStep('Módulos');
  next();
  await onStep('Confirmar');
};

beforeEach(() => {
  state.options = ok(OPTIONS);
  state.templates = ok([TEMPLATE]);
  state.history = ok({ data: [], total: 0 });
  state.validate = {
    mutateAsync: vi.fn<[unknown], Promise<unknown>>(() => Promise.resolve({ valid: true, conflicts: [] })),
    isPending: false,
  };
  state.create = { ...mutation(), isError: false };
  leadDraft.error = null;
});
afterEach(cleanup);

describe('OnboardingWizard (alta guiada)', () => {
  const drawFromLead = () =>
    render(
      <MemoryRouter initialEntries={['/platform/onboarding?leadId=lead-1']}>
        <OnboardingWizard />
      </MemoryRouter>,
    );

  it.each([
    [409, 'Este lead no se puede convertir en una empresa'],
    [404, 'El lead ya no existe'],
  ])('borrador del lead con %i: el mensaje, sin «Reintentar» y con la vuelta a Leads', (status, message) => {
    leadDraft.error = new ApiError(status, [message]);
    drawFromLead();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a Leads' })).toHaveAttribute('href', '/platform/leads');
    // El asistente no se dibuja vacío debajo del aviso.
    expect(screen.queryByRole('button', { name: 'Siguiente' })).not.toBeInTheDocument();
  });

  it('borrador del lead con otro error: se puede reintentar', () => {
    leadDraft.error = new ApiError(500, ['Se cayó']);
    drawFromLead();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Volver a Leads' })).not.toBeInTheDocument();
  });

  it('mientras cargan las opciones muestra el esqueleto; si fallan, el error con reintento', () => {
    state.options = loading();
    const { unmount } = draw();
    expect(screen.getByRole('status', { name: 'Cargando el alta guiada' })).toBeInTheDocument();
    unmount();
    const refetch = vi.fn();
    state.options = failed(refetch);
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('propone el identificador a partir del nombre hasta que se lo escribe a mano', () => {
    draw();
    type(/Nombre de la empresa/, 'Gas del Sur');
    expect(screen.getByLabelText(/Identificador/)).toHaveValue('gas-del-sur');
    type(/Identificador/, 'otro-slug');
    type(/Nombre de la empresa/, 'Gas del Norte');
    expect(screen.getByLabelText(/Identificador/)).toHaveValue('otro-slug');
  });

  it('no avanza con datos inválidos y no consulta al back', async () => {
    draw();
    type(/Nombre de la empresa/, 'x');
    type(/Identificador/, 'Con Mayus');
    next();
    expect(await screen.findByText(/Sólo minúsculas, números y guiones/)).toBeInTheDocument();
    expect(state.validate.mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Datos', level: 2 })).toBeInTheDocument();
  });

  it('valida el paso en el back y muestra el conflicto en su campo', async () => {
    state.validate.mutateAsync.mockResolvedValueOnce({
      valid: false,
      conflicts: [
        { field: 'company.slug', code: 'DISTRIBUTOR_SLUG_TAKEN', message: 'Ya hay una empresa con ese identificador' },
      ],
    });
    draw();
    type(/Nombre de la empresa/, 'Gas del Sur');
    next();
    expect(await screen.findByText('Ya hay una empresa con ese identificador')).toBeInTheDocument();
    expect(state.validate.mutateAsync).toHaveBeenCalledWith({ company: { name: 'Gas del Sur', slug: 'gas-del-sur' } });
    expect(screen.getByRole('heading', { name: 'Datos', level: 2 })).toBeInTheDocument();
  });

  it('desde un lead, cada paso se valida con su leadId (si lo descartaron, se entera en el paso)', async () => {
    drawFromLead();
    type(/Nombre de la empresa/, 'Gas del Sur');
    next();
    await waitFor(() =>
      expect(state.validate.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ leadId: 'lead-1' })),
    );
  });

  it('si la validación no responde, avisa y se queda en el paso', async () => {
    state.validate.mutateAsync.mockRejectedValueOnce(new ApiError(503, ['Sin conexión con el servidor']));
    draw();
    type(/Nombre de la empresa/, 'Gas del Sur');
    next();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión con el servidor');
  });

  it('recorre los siete pasos y crea la empresa con una clave de idempotencia', async () => {
    draw();
    await toConfirm();
    expect(screen.getByText('Prueba · 30 días de prueba')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Crear la empresa' }));
    await waitFor(() => expect(state.create.mutate).toHaveBeenCalledTimes(1));
    const [variables, handlers] = state.create.mutate.mock.calls[0] as [
      { body: unknown; idempotencyKey: string },
      { onSuccess: (result: unknown) => void },
    ];
    expect(variables.body).toEqual({
      company: { name: 'Gas del Sur', slug: 'gas-del-sur' },
      firstAdmin: { fullName: 'Ana Pérez', email: 'ana@gasdelsur.com' },
      plan: { code: 'trial' },
    });
    expect(variables.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);

    handlers.onSuccess({
      onboardingId: 'o-1',
      distributorId: 'd-1',
      slug: 'gas-del-sur',
      adminUserId: 'u-1',
      applied: [{ kind: 'catalog', templateId: 'c-1', name: 'Catálogo base', version: 2, created: 3 }],
    });
    expect(await screen.findByText('«Gas del Sur» quedó creada')).toBeInTheDocument();
    expect(screen.getByText(/Está en prueba/)).toBeInTheDocument();
    expect(screen.getByText('3 productos de «Catálogo base» (v2)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /\/d\/gas-del-sur\/ingresar/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver la empresa' })).toHaveAttribute('href', '/distributors/d-1');

    fireEvent.click(screen.getByRole('button', { name: 'Dar de alta otra' }));
    expect(await onStep('Datos')).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre de la empresa/)).toHaveValue('');
  });

  it('reintentar el mismo cuerpo usa la misma clave; un 409 de slug vuelve al paso Datos', async () => {
    draw();
    await toConfirm();
    fireEvent.click(screen.getByRole('button', { name: 'Crear la empresa' }));
    await waitFor(() => expect(state.create.mutate).toHaveBeenCalledTimes(1));
    const [first, handlers] = state.create.mutate.mock.calls[0] as [
      { idempotencyKey: string },
      { onError: (error: unknown) => void },
    ];
    handlers.onError(new ApiError(502, ['El servicio de cuentas no respondió'], 'FIREBASE_UNAVAILABLE'));
    expect(await screen.findByRole('alert')).toHaveTextContent('El servicio de cuentas no respondió');

    fireEvent.click(screen.getByRole('button', { name: /Crear la empresa|Reintentar el alta/ }));
    await waitFor(() => expect(state.create.mutate).toHaveBeenCalledTimes(2));
    const [second, again] = state.create.mutate.mock.calls[1] as [
      { idempotencyKey: string },
      { onError: (error: unknown) => void },
    ];
    expect(second.idempotencyKey).toBe(first.idempotencyKey);

    again.onError(new ApiError(409, ['Ya hay una empresa con ese identificador (slug)'], 'DISTRIBUTOR_SLUG_TAKEN'));
    expect(await onStep('Datos')).toBeInTheDocument();
    expect(screen.getByText('Ya hay una empresa con ese identificador (slug)')).toBeInTheDocument();
  });

  it('los módulos arrancan con los del plan y lo que se aparta viaja como excepción', async () => {
    draw();
    type(/Nombre de la empresa/, 'Gas del Sur');
    next();
    await onStep('Primer administrador');
    type(/Nombre completo/, 'Ana Pérez');
    type(/^Correo/, 'ana@gasdelsur.com');
    next();
    await onStep('Plan');
    fireEvent.click(screen.getByRole('radio', { name: /Prueba/ }));
    next();
    await onStep('Catálogo y zonas');
    fireEvent.change(screen.getByLabelText('Catálogo'), { target: { value: 'c-1' } });
    next();
    await onStep('Apariencia');
    next();
    await onStep('Módulos');
    expect(screen.getByRole('switch', { name: 'Mensajes habilitado' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('switch', { name: 'Compra express habilitado' }));
    expect(screen.getByText('Excepción')).toBeInTheDocument();
    next();
    await onStep('Confirmar');
    expect(screen.getByText('Compra express: habilitado')).toBeInTheDocument();
    expect(screen.getByText('Catálogo base')).toBeInTheDocument();
    expect(state.validate.mutateAsync).toHaveBeenCalledWith({ modules: { express: true } });
    expect(state.validate.mutateAsync).toHaveBeenCalledWith({ templates: { catalog: 'c-1' } });
  });

  it('se puede volver a un paso ya recorrido y no saltar a uno que falta', async () => {
    draw();
    type(/Nombre de la empresa/, 'Gas del Sur');
    next();
    await onStep('Primer administrador');
    expect(screen.getByRole('button', { name: /Plan/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(await onStep('Datos')).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre de la empresa/)).toHaveValue('Gas del Sur');
  });

  it('el historial muestra las altas hechas y las fallidas con su motivo', () => {
    state.history = ok({
      data: [
        {
          onboardingId: 'o-1',
          status: 'completed',
          distributorId: 'd-1',
          companyName: 'Gas del Sur',
          slug: 'gas-del-sur',
          planCode: 'trial',
          firstAdminEmail: 'ana@gasdelsur.com',
          applied: [],
          error: null,
          createdBy: { id: 's-1', name: 'Super' },
          createdAt: '2026-12-02T10:00:00Z',
        },
        {
          onboardingId: 'o-2',
          status: 'failed',
          distributorId: null,
          companyName: 'Gas Repetido',
          slug: 'gas-del-sur',
          planCode: 'trial',
          firstAdminEmail: 'otra@gas.com',
          applied: [],
          error: 'DISTRIBUTOR_SLUG_TAKEN',
          createdBy: { id: 's-1', name: 'Super' },
          createdAt: '2026-12-02T11:00:00Z',
        },
      ],
      total: 2,
    });
    draw();
    expect(screen.getByRole('link', { name: 'Gas del Sur' })).toHaveAttribute('href', '/distributors/d-1');
    expect(screen.getByText('No se creó')).toBeInTheDocument();
    expect(screen.getByText(/El identificador ya estaba en uso/)).toBeInTheDocument();
  });

  it('el historial muestra en curso el alta que todavía no terminó, sin motivo de falla', () => {
    state.history = ok({
      data: [
        {
          onboardingId: 'a-3',
          status: 'pending',
          distributorId: null,
          companyName: 'Gas en Curso',
          slug: 'gas-en-curso',
          planCode: 'trial',
          firstAdminEmail: 'ana@gas.com',
          applied: [],
          error: null,
          createdBy: { id: 's-1', name: 'Super' },
          createdAt: '2026-12-02T12:00:00Z',
        },
      ],
      total: 1,
    });
    draw();
    expect(screen.getByText('En curso')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Gas en Curso' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Falló al crear/)).not.toBeInTheDocument();
  });
});
