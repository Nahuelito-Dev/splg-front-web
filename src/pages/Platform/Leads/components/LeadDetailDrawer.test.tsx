import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeadDetail, LeadEvent, LeadStatus } from '../../../../services/api/leads';

const base = {
  leadId: 'lead-1',
  contactName: 'Ana Gómez',
  companyName: 'Gas Norte',
  city: 'Córdoba',
  source: 'landing_form',
  status: 'new',
  email: 'ana@example.com',
  phone: '3515551234',
  driversCount: 2,
  ordersPerDay: 8,
  assignedTo: null,
  discardReason: null,
  lastActivityAt: '2026-12-05T10:00:00.000Z',
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z',
  message: 'Necesito más información.',
  formPayload: { contactName: 'Ana Gómez', utm: { utmSource: 'google' } },
  utm: { utmSource: 'google' },
  discardNote: null,
  company: null,
  onboardingId: null,
  repeated: [],
} as LeadDetail;

const state = vi.hoisted(() => ({
  lead: undefined as unknown,
  events: [] as unknown[],
  change: vi.fn(),
  update: vi.fn(),
}));

vi.mock('../../../../services/queries/leads', () => {
  const idle = { mutate: vi.fn(), isPending: false };
  return {
    useLead: () => ({ data: state.lead, isPending: false, error: null }),
    useLeadEvents: () => ({ data: { items: state.events }, isPending: false }),
    useLeadAssignees: () => ({ data: [{ userId: 'u1', fullName: 'Sofía Ruiz', email: null }], error: null }),
    useUpdateLead: () => ({ mutate: state.update, isPending: false }),
    useAddLeadNote: () => idle,
    useDeleteLead: () => idle,
    useChangeLeadStatus: () => ({ mutate: state.change, isPending: false }),
  };
});

import { LeadDetailDrawer } from './LeadDetailDrawer';

const draw = () =>
  render(
    <MemoryRouter>
      <LeadDetailDrawer open leadId="lead-1" onClose={vi.fn()} />
    </MemoryRouter>,
  );
const choose = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar estado' }));
const openStatus = () => fireEvent.click(screen.getByRole('button', { name: 'Cambiar estado' }));

describe('LeadDetailDrawer', () => {
  beforeEach(() => {
    state.lead = base;
    state.events = [];
    state.change.mockReset();
    state.update.mockReset();
  });
  afterEach(cleanup);

  it('muestra los contactos y conserva las acciones de gestión', () => {
    draw();
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/3515551234');
    expect(screen.getByRole('link', { name: 'Dar de alta la empresa' })).toHaveAttribute(
      'href',
      '/platform/onboarding?leadId=lead-1',
    );
    expect(screen.getByRole('button', { name: 'Cambiar estado' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Dar de baja por spam' })).toBeEnabled();
  });

  it.each<LeadStatus>(['discarded', 'customer'])('un lead %s no ofrece dar de alta la empresa', (status) => {
    state.lead = { ...base, status };
    draw();
    expect(screen.queryByRole('link', { name: 'Dar de alta la empresa' })).not.toBeInTheDocument();
  });

  it('muestra lo que mandó legible y la UTM una sola vez, sin JSON', () => {
    draw();
    expect(within(screen.getByRole('region', { name: 'Lo que mandó' })).getByText('Ana Gómez')).toBeInTheDocument();
    expect(screen.getAllByText('google')).toHaveLength(1);
    expect(document.body.textContent).not.toContain('utmSource');
  });

  it('asigna eligiendo por nombre y permite dejarlo sin asignar', () => {
    draw();
    expect(screen.getByRole('option', { name: 'Sofía Ruiz' })).toBeInTheDocument();
    choose(/^Responsable/, 'u1');
    fireEvent.click(screen.getByRole('button', { name: 'Asignar' }));
    expect(state.update).toHaveBeenLastCalledWith({ id: 'lead-1', body: { assignedTo: 'u1' } }, expect.anything());
    choose(/^Responsable/, '');
    fireEvent.click(screen.getByRole('button', { name: 'Asignar' }));
    expect(state.update).toHaveBeenLastCalledWith({ id: 'lead-1', body: { assignedTo: null } }, expect.anything());
  });

  it('el historial sale en castellano', () => {
    state.events = [
      { eventId: 'e2', type: 'assigned', payload: { from: null, to: 'u1' }, toStatus: null },
      { eventId: 'e1', type: 'form_resubmitted', payload: null, toStatus: null },
    ].map((item) => ({ ...item, fromStatus: null, note: null, actor: null, createdAt: base.createdAt }) as LeadEvent);
    draw();
    expect(screen.getByText('Asignado a Sofía Ruiz')).toBeInTheDocument();
    expect(screen.getByText('Volvió a escribir')).toBeInTheDocument();
  });

  it('descartar sin motivo marca el campo y no manda nada', async () => {
    draw();
    openStatus();
    choose(/Nuevo estado/, 'discarded');
    save();
    expect(await screen.findByText('Elegí el motivo del descarte')).toBeInTheDocument();
    expect(screen.getByLabelText(/Motivo del descarte/)).toHaveAttribute('aria-invalid', 'true');
    expect(state.change).not.toHaveBeenCalled();
  });

  it('el motivo «Otro» pide la explicación en su campo y, con ella, se guarda', async () => {
    draw();
    openStatus();
    choose(/Nuevo estado/, 'discarded');
    choose(/Motivo del descarte/, 'other');
    save();
    expect(await screen.findByText('Explicá el motivo del descarte')).toBeInTheDocument();
    expect(state.change).not.toHaveBeenCalled();
    choose(/^Nota\*/, 'No vende gas');
    save();
    await waitFor(() =>
      expect(state.change).toHaveBeenCalledWith(
        {
          id: 'lead-1',
          body: { status: 'discarded', note: undefined, discardReason: 'other', discardNote: 'No vende gas' },
        },
        expect.anything(),
      ),
    );
  });

  it('reabrir un descartado exige la nota', async () => {
    state.lead = { ...base, status: 'discarded' };
    draw();
    openStatus();
    choose(/Nuevo estado/, 'in_review');
    save();
    expect(await screen.findByText('Escribí una nota al reabrir')).toBeInTheDocument();
    expect(state.change).not.toHaveBeenCalled();
  });
});
