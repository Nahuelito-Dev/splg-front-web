import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Badge, Button, DetailList, Drawer, FichaTimeline, Select, TextArea } from '../../../../common/components/ui';
import { errorMessage } from '../../../../services/api/errors';
import type { LeadStatus } from '../../../../services/api/leads';
import {
  useAddLeadNote,
  useDeleteLead,
  useLead,
  useLeadAssignees,
  useLeadEvents,
  useUpdateLead,
} from '../../../../services/queries/leads';
import { formatDateTime, formatNumber } from '../../../../utils/format';
import { confirm, notify } from '../../../../utils/notifications';
import {
  canAssign,
  canConvert,
  eventDetail,
  eventTitle,
  payloadItems,
  SOURCE_LABEL,
  STATUS_LABEL,
  utmItems,
} from '../leadRules';
import { StatusChangeModal } from './StatusChangeModal';

interface Props {
  open: boolean;
  leadId: string | null;
  onClose: () => void;
}

const statusTone = (status: LeadStatus) =>
  status === 'discarded' ? 'danger' : status === 'customer' ? 'success' : status === 'new' ? 'info' : 'primary';
const SECTION_TITLE = 'mb-2 text-xs font-semibold uppercase tracking-wide text-muted';

export const LeadDetailDrawer = ({ open, leadId, onClose }: Props) => {
  const detail = useLead(open ? leadId : null);
  const events = useLeadEvents(open ? leadId : null);
  const assignees = useLeadAssignees();
  const update = useUpdateLead();
  const addNote = useAddLeadNote();
  const remove = useDeleteLead();
  const [statusOpen, setStatusOpen] = useState(false);
  const [assignee, setAssignee] = useState('');
  const [note, setNote] = useState('');
  const lead = detail.data;
  useEffect(() => {
    if (lead) setAssignee(lead.assignedTo?.userId ?? '');
  }, [lead]);

  const team = assignees.data ?? [];
  const current = lead?.assignedTo;
  const assigneeOptions = [
    { value: '', label: 'Sin asignar' },
    ...team.map((person) => ({ value: person.userId, label: person.fullName })),
    // Quien lo tiene asignado puede no estar más en la lista (bloqueado o dado de baja).
    ...(current && !team.some((person) => person.userId === current.userId)
      ? [{ value: current.userId, label: current.name }]
      : []),
  ];
  const names: Record<string, string> = Object.fromEntries(team.map((person) => [person.userId, person.fullName]));
  if (current) names[current.userId] ??= current.name;
  const history = events.data?.items ?? [];
  // Sólo el hito más reciente que dejó al lead en su estado lleva «Estado actual».
  const currentEventId = history.find((event) => event.toStatus === lead?.status)?.eventId;
  const sent = lead ? payloadItems(lead.formPayload) : [];
  const utm = lead ? utmItems(lead.utm) : [];

  const spam = async () => {
    if (!lead) return;
    const approved = await confirm({
      title: '¿Dar de baja este lead como spam?',
      text: 'La baja es lógica: deja de aparecer en el listado y conserva su historial para auditoría.',
      confirmText: 'Dar de baja',
      danger: true,
    });
    if (!approved) return;
    remove.mutate(lead.leadId, {
      onSuccess: () => {
        notify.success('Lead dado de baja');
        onClose();
      },
      onError: (error) => notify.error(errorMessage(error)),
    });
  };
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={lead?.contactName ?? 'Lead'}
      description={lead ? `${lead.companyName ?? 'Sin empresa'} · ${SOURCE_LABEL[lead.source]}` : 'Cargando lead'}
      size="lg"
      footer={
        lead && (
          <>
            <Button variant="secondary" onClick={() => setStatusOpen(true)}>
              Cambiar estado
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => void spam()}>
              Dar de baja por spam
            </Button>
          </>
        )
      }
    >
      {detail.isPending ? (
        <div className="space-y-3" role="status" aria-label="Cargando lead">
          <div className="h-6 w-1/2 animate-pulse rounded bg-surface-muted" />
          <div className="h-40 animate-pulse rounded bg-surface-muted" />
        </div>
      ) : detail.error ? (
        <p className="text-danger">No se pudo cargar el lead.</p>
      ) : lead ? (
        <div className="space-y-6">
          <DetailList
            items={[
              {
                label: 'Estado',
                value: <Badge label={{ text: STATUS_LABEL[lead.status], tone: statusTone(lead.status) }} />,
              },
              { label: 'Empresa', value: lead.companyName },
              { label: 'Ciudad', value: lead.city },
              {
                label: 'Correo',
                value: lead.email && (
                  <a className="text-primary hover:underline" href={`mailto:${lead.email}`}>
                    {lead.email}
                  </a>
                ),
              },
              {
                label: 'Teléfono',
                value: lead.phone && (
                  <span className="flex gap-3">
                    <a className="text-primary hover:underline" href={`tel:${lead.phone}`}>
                      Llamar
                    </a>
                    <a
                      className="text-primary hover:underline"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://wa.me/${lead.phone.replace(/\D/g, '')}`}
                    >
                      WhatsApp
                    </a>
                  </span>
                ),
              },
              { label: 'Choferes', value: formatNumber(lead.driversCount) },
              { label: 'Pedidos por día', value: formatNumber(lead.ordersPerDay) },
              { label: 'Mensaje', value: lead.message, wide: true },
            ]}
          />
          {sent.length > 0 && (
            <section aria-label="Lo que mandó">
              <h3 className={SECTION_TITLE}>Lo que mandó</h3>
              <DetailList items={sent} className="break-words" />
            </section>
          )}
          {utm.length > 0 && (
            <section aria-label="UTM">
              <h3 className={SECTION_TITLE}>UTM</h3>
              <DetailList items={utm} className="break-all" />
            </section>
          )}
          {lead.repeated.length > 0 && (
            <section>
              <h3 className={SECTION_TITLE}>Leads repetidos</h3>
              <p className="text-sm text-warn">Ya nos escribió antes ({lead.repeated.length}).</p>
            </section>
          )}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Gestión</h3>
            {canAssign(lead.status) && (
              <>
                <Select
                  label="Responsable"
                  options={assigneeOptions}
                  value={assignee}
                  disabled={!assignees.data}
                  error={assignees.error ? 'No se pudo cargar la lista de responsables' : undefined}
                  onChange={(event) => setAssignee(event.target.value)}
                />
                <Button
                  variant="secondary"
                  disabled={!assignees.data}
                  loading={update.isPending}
                  onClick={() =>
                    update.mutate(
                      { id: lead.leadId, body: { assignedTo: assignee || null } },
                      {
                        onSuccess: () => notify.success('Responsable actualizado'),
                        onError: (error) => notify.error(errorMessage(error)),
                      },
                    )
                  }
                >
                  Asignar
                </Button>
              </>
            )}
            <TextArea label="Nota interna" value={note} onChange={(event) => setNote(event.target.value)} />
            <Button
              variant="secondary"
              disabled={!note.trim()}
              loading={addNote.isPending}
              onClick={() =>
                addNote.mutate(
                  { id: lead.leadId, note: note.trim() },
                  {
                    onSuccess: () => {
                      setNote('');
                      notify.success('Nota agregada');
                    },
                    onError: (error) => notify.error(errorMessage(error)),
                  },
                )
              }
            >
              Agregar nota
            </Button>
            {canConvert(lead.status) && (
              <Link
                className="inline-flex h-10 items-center rounded-[10px] bg-primary px-4 text-sm font-medium text-on-primary"
                to={`/platform/onboarding?leadId=${lead.leadId}`}
              >
                Dar de alta la empresa
              </Link>
            )}
          </section>
          <section>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Historial</h3>
            {events.isPending ? (
              <div className="h-24 animate-pulse rounded bg-surface-muted" />
            ) : (
              <FichaTimeline
                items={history.map((event) => ({
                  id: event.eventId,
                  title: eventTitle(event, { assignees: names, companyName: lead.company?.name }),
                  when: formatDateTime(event.createdAt),
                  actor: event.actor?.name,
                  note: eventDetail(event),
                  state:
                    event.eventId !== currentEventId
                      ? 'done'
                      : event.toStatus === 'discarded'
                        ? 'cancelled'
                        : 'current',
                  tone: event.toStatus ? statusTone(event.toStatus) : undefined,
                }))}
              />
            )}
          </section>
        </div>
      ) : null}
      {lead && (
        <StatusChangeModal
          leadId={lead.leadId}
          current={lead.status}
          open={statusOpen}
          onClose={() => setStatusOpen(false)}
        />
      )}
    </Drawer>
  );
};
