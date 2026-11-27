import { Ban } from 'lucide-react';
import {
  Card,
  CardHeader,
  EmptyState,
  FichaTimeline,
  ListSkeleton,
  type FichaTimelineItem,
} from '../../../../common/components/ui';
import { errorMessage } from '../../../../services/api/errors';
import { useCustomerVetos } from '../../../../services/queries/customers';
import { useUserNames } from '../../../../services/queries/userNames';
import { formatDateTime } from '../../../../utils/format';
import { vetoTimeline } from '../../vetoRules';

/**
 * La historia de vetos del cliente en esta empresa: quién lo vetó, cuándo y por qué, y quién lo levantó. Es de lectura
 * (`GET /v3/customers/:id/vetos`): también la ve el administrador general en modo soporte.
 */
export const CustomerVetoCard = ({ customerId }: { customerId: string }) => {
  const { data, isPending, error, refetch } = useCustomerVetos(customerId);
  const entries = vetoTimeline(data ?? []);
  const names = useUserNames(entries.map((entry) => entry.actorId));

  const items: FichaTimelineItem[] = entries.map((entry) => ({
    id: entry.id,
    title: entry.kind === 'vetoed' ? 'Vetado' : 'Veto levantado',
    when: formatDateTime(entry.at),
    actor: entry.actorId
      ? `${entry.kind === 'vetoed' ? 'Por' : 'Lo levantó'} ${names.nameOf(entry.actorId) ?? 'otro administrador'}`
      : 'Por una cuenta que ya no existe',
    note: entry.reason ? `Motivo: ${entry.reason}` : undefined,
    state: entry.kind === 'vetoed' && entry.current ? 'cancelled' : 'done',
  }));

  return (
    <Card>
      <CardHeader title="Historia de vetos" className="border-b border-outline p-4" />
      {isPending ? (
        <ListSkeleton rows={2} columns={2} />
      ) : error ? (
        <div role="alert" className="space-y-2 p-4 text-sm text-danger">
          <p>No se pudo cargar la historia de vetos: {errorMessage(error)}</p>
          <button type="button" className="font-semibold underline" onClick={() => void refetch()}>
            Reintentar
          </button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={Ban} title="Sin vetos" description="Este cliente nunca fue vetado en esta distribuidora." />
      ) : (
        <FichaTimeline items={items} className="p-4" />
      )}
    </Card>
  );
};
