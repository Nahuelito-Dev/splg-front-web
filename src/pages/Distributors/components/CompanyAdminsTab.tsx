import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LockKeyhole, LockKeyholeOpen, MailPlus, UserPlus } from 'lucide-react';
import { Badge, Button, Card, EmptyState, IdentityCell, ReasonModal, RowActions } from '../../../common/components/ui';
import { errorMessage } from '../../../services/api/errors';
import type { CompanyAdminV3 } from '../../../services/api/types';
import { useBlockCompanyAdmin, useSendCompanyAdminAccessLink } from '../../../services/queries/platformConsole';
import { formatDateTime } from '../../../utils/format';
import { notify } from '../../../utils/notifications';
import { REASON_MAX, validateStatusReason } from '../companyStatus';
import { NewCompanyAdminModal } from './NewCompanyAdminModal';

type Action = 'access' | 'block' | 'unblock';

const nameOf = (admin: CompanyAdminV3) => admin.name ?? admin.email ?? 'el administrador';

const ACTION_TEXT: Record<
  Action,
  { title: string; confirm: string; done: string; describe: (name: string) => string }
> = {
  access: {
    title: 'Enviar el enlace de acceso',
    confirm: 'Enviar enlace',
    done: 'Enlace de acceso enviado',
    describe: (name) =>
      `${name} recibe un correo con el enlace para crear una contraseña nueva. La actual sigue andando.`,
  },
  block: {
    title: 'Bloquear administrador',
    confirm: 'Bloquear',
    done: 'Administrador bloqueado',
    describe: (name) =>
      `${name} deja de poder entrar al panel y se cierran sus sesiones. Se puede desbloquear después.`,
  },
  unblock: {
    title: 'Desbloquear administrador',
    confirm: 'Desbloquear',
    done: 'Administrador desbloqueado',
    describe: (name) => `${name} vuelve a poder entrar al panel con su contraseña.`,
  },
};

interface Props {
  companyId: string;
  companyName: string;
  admins: CompanyAdminV3[];
}

/**
 * Los administradores de la empresa (cuentas del panel) y lo que la plataforma puede hacer para devolverles el acceso:
 * dar de alta, reenviar el enlace y bloquear o desbloquear. Cada acción pide motivo, se audita y se avisa a la empresa.
 */
export const CompanyAdminsTab = ({ companyId, companyName, admins }: Props) => {
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState<{ admin: CompanyAdminV3; action: Action } | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const sendLink = useSendCompanyAdminAccessLink(companyId);
  const block = useBlockCompanyAdmin(companyId);
  const text = pending && ACTION_TEXT[pending.action];
  const withAccess = admins.some((admin) => !admin.blocked);

  const close = () => {
    setPending(null);
    setServerError(null);
  };
  const run = (reason: string) => {
    if (!pending) return;
    const { admin, action } = pending;
    setServerError(null);
    const callbacks = {
      onSuccess: () => {
        notify.success(ACTION_TEXT[action].done);
        close();
      },
      onError: (error: Error) => setServerError(errorMessage(error)),
    };
    if (action === 'access') sendLink.mutate({ userId: admin.userId, reason }, callbacks);
    else block.mutate({ userId: admin.userId, blocked: action === 'block', reason }, callbacks);
  };

  return (
    <Card className="p-2 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-3">
        <p className="text-sm text-muted">Las cuentas que entran al panel de la empresa.</p>
        <Button size="sm" icon={<UserPlus />} onClick={() => setCreating(true)}>
          Nuevo administrador
        </Button>
      </div>

      {!withAccess && (
        <p role="alert" className="mx-2 mb-3 rounded-lg bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
          Nadie puede entrar al panel de esta empresa. Dá de alta un administrador
          {admins.length > 0 && ' o desbloqueá uno'}.
        </p>
      )}

      {admins.length === 0 ? (
        <EmptyState title="Sin administradores" description="Esta empresa todavía no tiene administradores." />
      ) : (
        <ul className="divide-y divide-outline">
          {admins.map((admin) => (
            <li key={admin.userId} className="flex flex-wrap items-center justify-between gap-3 px-2 py-3">
              <Link
                to={`/users/details/${admin.userId}`}
                className="min-w-0 rounded-lg hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <IdentityCell
                  title={admin.name ?? 'Sin nombre'}
                  subtitle={admin.email ?? undefined}
                  avatarName={admin.name ?? admin.email ?? '?'}
                />
              </Link>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                {admin.blocked && <Badge label={{ text: 'Bloqueado', tone: 'danger' }} />}
                {admin.pendingAccess && !admin.blocked && <Badge label={{ text: 'Nunca ingresó', tone: 'warn' }} />}
                <Badge label={{ text: admin.staffRole ?? 'Sin rol de personal', tone: 'neutral' }} />
                {admin.lastLoginAt && <span>Último ingreso: {formatDateTime(admin.lastLoginAt)}</span>}
                <RowActions
                  rowLabel={nameOf(admin)}
                  actions={[
                    {
                      label: 'Enviar enlace de acceso',
                      icon: MailPlus,
                      onClick: () => setPending({ admin, action: 'access' }),
                      blockedReason: admin.blocked ? 'Está bloqueado: primero desbloquealo' : undefined,
                    },
                    admin.blocked
                      ? {
                          label: 'Desbloquear',
                          icon: LockKeyholeOpen,
                          onClick: () => setPending({ admin, action: 'unblock' }),
                        }
                      : {
                          label: 'Bloquear',
                          icon: LockKeyhole,
                          tone: 'danger',
                          onClick: () => setPending({ admin, action: 'block' }),
                          blockedReason: admin.lastActive ? 'Es el último que puede entrar a la empresa' : undefined,
                        },
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <NewCompanyAdminModal
        open={creating}
        onClose={() => setCreating(false)}
        companyId={companyId}
        companyName={companyName}
      />
      <ReasonModal
        open={pending !== null}
        onClose={close}
        title={text?.title ?? ''}
        description={pending && text ? `${text.describe(nameOf(pending.admin))} Se avisa a la empresa.` : ''}
        placeholder="Por qué se hace (queda en la auditoría)"
        confirmLabel={text?.confirm ?? 'Confirmar'}
        danger={pending?.action === 'block'}
        validateReason={validateStatusReason}
        reasonHint={(reason) => `${reason.trim().length}/${REASON_MAX}`}
        serverError={serverError}
        onReasonChange={() => setServerError(null)}
        loading={sendLink.isPending || block.isPending}
        onConfirm={run}
      />
    </Card>
  );
};
