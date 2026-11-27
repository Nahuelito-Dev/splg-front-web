import { useState } from 'react';
import { ReasonModal } from '../../common/components/ui';
import { missingPermisoHint, usePermiso, usePermissions } from '../../hooks';
import { errorMessage } from '../../services/api/errors';
import type { Customer } from '../../services/api/types';
import { useLiftCustomerVeto, useVetoCustomer } from '../../services/queries/customers';
import { confirm, notify } from '../../utils/notifications';
import { removalError } from './customerRemoval';
import { liftVetoConfirmation, vetoModalCopy, vetoReasonError, vetoReasonHint } from './vetoRules';

/**
 * Vetar y levantar el veto de un cliente, para la lista y la ficha. Es del administrador de la empresa con
 * `clientes.gestionar`: el administrador general en modo soporte (sólo lectura) o fuera de una empresa no ve las acciones.
 * Sin el permiso se ven apagadas con el motivo.
 */
export const useVetoActions = () => {
  const { readOnly, needsDistributor } = usePermissions();
  const manage = usePermiso('clientes.gestionar');
  const vetoCustomer = useVetoCustomer();
  const liftVeto = useLiftCustomerVeto();
  const [target, setTarget] = useState<Customer | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const visible = !readOnly && !needsDistributor;
  const blockedReason = missingPermisoHint(manage, 'Gestionar los clientes');

  const closeModal = () => {
    setTarget(null);
    setServerError(null);
  };

  const requestVeto = (customer: Customer) => {
    setServerError(null);
    setTarget(customer);
  };

  const requestLift = async (customer: Customer) => {
    const confirmed = await confirm(liftVetoConfirmation(customer.user?.full_name));
    if (!confirmed) return;
    liftVeto.mutate(customer.customer_id, {
      onSuccess: () => notify.success('Veto levantado'),
      onError: (error) => notify.error(removalError(error)),
    });
  };

  const modal = (
    <ReasonModal
      open={target !== null}
      onClose={closeModal}
      {...vetoModalCopy(target?.user?.full_name)}
      reasonLabel="Motivo del veto"
      placeholder="Qué pasó: queda en la historia del cliente"
      validateReason={vetoReasonError}
      reasonHint={vetoReasonHint}
      serverError={serverError}
      onReasonChange={() => setServerError(null)}
      loading={vetoCustomer.isPending}
      onConfirm={(reason) => {
        if (!target) return;
        vetoCustomer.mutate(
          { id: target.customer_id, body: { reason } },
          {
            onSuccess: () => {
              notify.success('Cliente vetado');
              closeModal();
            },
            onError: (error) => setServerError(errorMessage(removalError(error))),
          },
        );
      }}
    />
  );

  return { visible, blockedReason, requestVeto, requestLift: (c: Customer) => void requestLift(c), modal };
};
