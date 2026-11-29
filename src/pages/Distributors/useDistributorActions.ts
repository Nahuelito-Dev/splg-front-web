import { useDeleteDistributor } from '../../services/queries/distributors';
import { confirm, notify } from '../../utils/notifications';
import type { CompanyRef } from './companyStatus';

/** La baja de una empresa: el listado y la ficha comparten la confirmación. El estado se cambia con `useCompanyStatusChange`. */
export const useDistributorActions = (callbacks: { onDeleted?: () => void } = {}) => {
  const deleteDistributor = useDeleteDistributor();

  const remove = async (distributor: Pick<CompanyRef, 'id' | 'name'>) => {
    const confirmed = await confirm({
      title: `¿Dar de baja "${distributor.name}"?`,
      text:
        'Es una baja lógica: sus choferes, administradores, clientes y pedidos quedan intactos en la base, ' +
        'pero la empresa deja de listarse y de poder resolverse (nuevos pedidos de sus clientes van a fallar). ' +
        'No hay forma de deshacerlo desde el panel.',
      confirmText: 'Dar de baja',
      danger: true,
    });
    if (!confirmed) return;

    deleteDistributor.mutate(distributor.id, {
      onSuccess: () => {
        notify.success('Empresa dada de baja');
        callbacks.onDeleted?.();
      },
      onError: notify.error,
    });
  };

  return { remove, busy: deleteDistributor.isPending };
};
