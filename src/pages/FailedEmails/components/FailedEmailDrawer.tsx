import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, DetailList, Drawer, ErrorState, ReasonModal, Skeleton } from '../../../common/components/ui';
import { missingPermisoHint, usePermiso } from '../../../hooks';
import type { EmailOutboxItem } from '../../../services/api/types';
import { useDiscardEmail, useEmailOutboxDetail, useResendEmail } from '../../../services/queries/emailOutbox';
import { formatDateTime, formatShortId } from '../../../utils/format';
import {
  EMAIL_DISCARD_REASON,
  EMAIL_ERROR_KIND,
  NOTIFICATION_STATUS,
  labelOf,
  notificationTypeLabel,
} from '../../../utils/statusLabels';
import { notify } from '../../../utils/notifications';
import { emailActionErrorMessage, emailStatusLabel, nextAttemptText, RESEND_PERMISO } from '../emailOutboxRules';

interface Props {
  /** El correo abierto (el que viene de la lista); el detalle completo se pide aparte. */
  item: EmailOutboxItem | null;
  now: number;
  onClose: () => void;
}

/**
 * El detalle de un correo: estado, último error, historia de intentos y avisos que lo cerraron. Nunca muestra el
 * HTML ni la dirección completa. «Reenviar» (sólo si `canResend`) y «Descartar» piden `avisos.reenviar`.
 */
export const FailedEmailDrawer = ({ item, now, onClose }: Props) => {
  const detail = useEmailOutboxDetail(item?.id);
  const permiso = usePermiso(RESEND_PERMISO);
  const resend = useResendEmail();
  const discard = useDiscardEmail();
  const [discarding, setDiscarding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  if (!item) return null;

  const data = detail.data ?? item;
  const canResend = data.canResend;
  const canDiscard = data.status === 'failed' || data.status === 'pending';
  const next = data.status === 'pending' ? nextAttemptText(data.nextAttemptAt, now) : null;
  const hint = missingPermisoHint(permiso, 'Reenviar avisos');

  const fail = (error: unknown) => setActionError(emailActionErrorMessage(error));
  const doResend = () => {
    setActionError(null);
    resend.mutate(item.id, {
      onSuccess: () => notify.success('El correo volvió a la cola y se envía en unos segundos'),
      onError: fail,
    });
  };
  const doDiscard = (reason: string) => {
    setActionError(null);
    discard.mutate(
      { id: item.id, reason: reason.trim() || undefined },
      {
        onSuccess: () => {
          setDiscarding(false);
          notify.success('Correo descartado');
        },
        onError: (error) => {
          setDiscarding(false);
          fail(error);
        },
      },
    );
  };

  return (
    <Drawer
      open
      onClose={onClose}
      size="md"
      title={data.typeLabel}
      description={`Encolado el ${formatDateTime(data.createdAt)}`}
      footer={
        permiso.allowed && (canResend || canDiscard) ? (
          <>
            {canDiscard && (
              <Button variant="secondary" disabled={discard.isPending} onClick={() => setDiscarding(true)}>
                Descartar
              </Button>
            )}
            {canResend && (
              <Button loading={resend.isPending} title={hint} onClick={doResend}>
                Reenviar
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {actionError && (
          <p role="alert" className="rounded-lg border border-danger bg-danger-soft p-3 text-sm text-danger">
            {actionError}
          </p>
        )}
        {data.lastError && data.status !== 'sent' && (
          <p role="alert" className="rounded-lg border border-danger bg-danger-soft p-3 text-sm text-danger">
            {data.lastErrorKind ? `${EMAIL_ERROR_KIND[data.lastErrorKind] ?? data.lastErrorKind}: ` : ''}
            {data.lastError}
          </p>
        )}
        <DetailList
          items={[
            {
              label: 'Estado',
              value: (
                <span className="flex flex-wrap items-center gap-2">
                  <Badge label={emailStatusLabel(data)} />
                  {next && <span className="text-xs text-muted">{next}</span>}
                </span>
              ),
            },
            { label: 'Destinatario', value: data.recipientMasked },
            { label: 'Asunto', value: data.subject },
            { label: 'Intentos', value: `${data.attempts} de ${data.maxAttempts}` },
            ...(data.discardReason
              ? [
                  {
                    label: 'Por qué se descartó',
                    value: EMAIL_DISCARD_REASON[data.discardReason] ?? data.discardReason,
                  },
                ]
              : []),
            ...(data.sentAt ? [{ label: 'Enviado', value: formatDateTime(data.sentAt) }] : []),
            ...(data.closedAt ? [{ label: 'Cerrado', value: formatDateTime(data.closedAt) }] : []),
            {
              label: 'Pedido',
              value: data.orderId ? (
                <Link className="font-semibold text-primary underline" to={`/orders/${data.orderId}`}>
                  {formatShortId(data.orderId)}
                </Link>
              ) : (
                '—'
              ),
            },
          ]}
        />
        {!permiso.allowed && permiso.known && (
          <p className="text-xs text-muted">Para reenviar o descartar hace falta el permiso «Reenviar avisos».</p>
        )}
        {permiso.allowed && !canResend && data.status !== 'sent' && (
          <p className="text-xs text-muted">
            Este correo no se puede reenviar (es muy viejo, venció o su tipo no se reenvía). Si hace falta, el cliente
            tiene que pedirlo de nuevo.
          </p>
        )}
        {detail.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : detail.error ? (
          <ErrorState error={detail.error} resource="El detalle del correo" onRetry={() => void detail.refetch()} />
        ) : (
          <>
            <section aria-label="Intentos de envío">
              <h3 className="text-sm font-semibold text-ink">Intentos de envío</h3>
              {detail.data.attemptLog.length === 0 ? (
                <p className="mt-1 text-xs text-muted">Todavía no hubo intentos.</p>
              ) : (
                <ol className="mt-2 space-y-1.5 text-xs">
                  {detail.data.attemptLog.map((attempt, index) => (
                    <li key={`${attempt.at}-${index}`} className="leading-snug">
                      <span className="text-muted">{formatDateTime(attempt.at)} · </span>
                      <span className="font-medium text-ink">
                        {attempt.kind === 'ok' ? 'Salió' : (EMAIL_ERROR_KIND[attempt.kind] ?? attempt.kind)}
                      </span>
                      <span className="text-muted"> · {attempt.ms} ms</span>
                      {attempt.error && <span className="block break-words text-muted">{attempt.error}</span>}
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <section aria-label="Avisos registrados">
              <h3 className="text-sm font-semibold text-ink">Avisos registrados</h3>
              {detail.data.notifications.length === 0 ? (
                <p className="mt-1 text-xs text-muted">Todavía no quedó registrado ningún resultado final.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs">
                  {detail.data.notifications.map((n) => (
                    <li key={n.notificationLogId} className="flex flex-wrap items-center gap-2">
                      <Badge label={labelOf(NOTIFICATION_STATUS, n.status)} />
                      <span className="text-ink">{notificationTypeLabel(n.type)}</span>
                      <span className="text-muted">{formatDateTime(n.createdAt)}</span>
                      {n.error && <span className="w-full break-words text-muted">{n.error}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
      <ReasonModal
        open={discarding}
        onClose={() => setDiscarding(false)}
        title="Descartar el correo"
        description="El correo no se va a enviar. Queda registrado como descartado a mano, con el motivo si lo escribís."
        placeholder="Por ejemplo: el cliente ya lo resolvió por teléfono"
        confirmLabel="Descartar correo"
        required={false}
        validateReason={(reason) => (reason.length > 200 ? 'El motivo no puede pasar de 200 caracteres' : undefined)}
        loading={discard.isPending}
        closeBlocked={discard.isPending}
        onConfirm={doDiscard}
      />
    </Drawer>
  );
};
