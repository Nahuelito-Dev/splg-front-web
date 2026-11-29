import { History } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  FichaTimeline,
  LoadingState,
  type FichaTimelineItem,
} from '../../../common/components/ui';
import type { CompanyStatusHistoryItem } from '../../../services/api/types';
import { useCompanyStatusHistory } from '../../../services/queries/platformConsole';
import { formatDateTime } from '../../../utils/format';
import { COMPANY_STATE, labelOf } from '../../../utils/statusLabels';

/** Quién hizo el cambio: sin actor (id nulo) es lo que dejó la migración de datos. */
const actorOf = (item: CompanyStatusHistoryItem): string =>
  item.actor.id === null ? 'Migración de datos' : `Por ${item.actor.name}`;

const toTimelineItems = (items: CompanyStatusHistoryItem[]): FichaTimelineItem[] =>
  items.map((item, index) => {
    const next = labelOf(COMPANY_STATE, item.newStatus);
    return {
      id: item.id,
      title: `${labelOf(COMPANY_STATE, item.previousStatus).text} → ${next.text}`,
      when: formatDateTime(item.createdAt),
      actor: actorOf(item),
      note: `Motivo: ${item.reason}`,
      state: index === 0 ? 'current' : 'done',
      tone: next.tone,
    };
  });

/** La línea de tiempo de estados de la empresa (`GET /v3/platform/companies/:id/status-history`), de a páginas. */
export const CompanyStatusTab = ({ companyId }: { companyId: string }) => {
  const { data, isPending, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useCompanyStatusHistory(companyId);
  const items = data?.pages.flatMap((page) => page.items) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  return (
    <Card className="min-w-0 p-6">
      {isPending ? (
        <LoadingState label="Cargando el historial de estados…" />
      ) : error ? (
        <ErrorState error={error} resource="El historial de estados" onRetry={() => void refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title="Sin cambios de estado"
          description="Esta empresa todavía no cambió de estado: cada suspensión, reactivación o paso a prueba queda acá."
        />
      ) : (
        <>
          <FichaTimeline items={toTimelineItems(items)} />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>
              {items.length} de {total} {total === 1 ? 'cambio' : 'cambios'}
            </span>
            {hasNextPage && (
              <Button size="sm" variant="secondary" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                Ver cambios anteriores
              </Button>
            )}
          </div>
        </>
      )}
    </Card>
  );
};
