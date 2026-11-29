import { useState, type ReactNode } from 'react';
import { ReasonModal } from '../../common/components/ui';
import { errorMessage } from '../../services/api/errors';
import { useChangeCompanyStatus } from '../../services/queries/platformConsole';
import { notify } from '../../utils/notifications';
import {
  REASON_MAX,
  statusActionsOf,
  statusChangeText,
  statusChangedMessage,
  validateStatusReason,
  type CompanyRef,
  type ManagedStatus,
} from './companyStatus';

interface Pending {
  company: CompanyRef;
  target: ManagedStatus;
}

/**
 * Suspender, reactivar o pasar a prueba una empresa: el listado y la ficha comparten el diálogo, que pide el motivo
 * (obligatorio, queda en el historial) y muestra el rechazo de la API sin cerrarse. `dialog` se dibuja una vez en la página.
 */
export const useCompanyStatusChange = (): {
  request: (company: CompanyRef, target: ManagedStatus) => void;
  dialog: ReactNode;
} => {
  const [pending, setPending] = useState<Pending | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const change = useChangeCompanyStatus();

  const close = () => {
    setPending(null);
    setServerError(null);
  };

  const action = pending ? statusActionsOf(pending.company).find((a) => a.target === pending.target) : undefined;

  const dialog = (
    <ReasonModal
      open={pending !== null}
      onClose={close}
      title={pending ? `${action?.label ?? 'Cambiar estado'}: ${pending.company.name}` : ''}
      description={pending ? statusChangeText(pending.company, pending.target) : ''}
      reasonLabel="Motivo"
      placeholder="Por qué se cambia el estado (queda en el historial)"
      confirmLabel={action?.label ?? 'Confirmar'}
      danger={action?.danger ?? false}
      validateReason={validateStatusReason}
      reasonHint={(reason) => `${reason.trim().length}/${REASON_MAX}`}
      serverError={serverError}
      onReasonChange={() => setServerError(null)}
      loading={change.isPending}
      onConfirm={(reason) => {
        if (!pending) return;
        setServerError(null);
        change.mutate(
          { id: pending.company.id, status: pending.target, reason },
          {
            onSuccess: () => {
              notify.success(statusChangedMessage(pending.target));
              close();
            },
            onError: (error) => setServerError(errorMessage(error)),
          },
        );
      }}
    />
  );

  return { request: (company, target) => setPending({ company, target }), dialog };
};
