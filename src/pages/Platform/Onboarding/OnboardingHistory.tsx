import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '../../../common/components/ui';
import type { OnboardingHistoryItem } from '../../../services/api/types';
import { useOnboardingHistory } from '../../../services/queries/onboarding';
import { formatDateTime } from '../../../utils/format';
import type { Label } from '../../../utils/statusLabels';
import { failureText } from './onboardingRules';

const PAGE_SIZE = 5;

const STATUS: Record<OnboardingHistoryItem['status'], Label> = {
  pending: { text: 'En curso', tone: 'warn' },
  completed: { text: 'Creada', tone: 'success' },
  failed: { text: 'No se creó', tone: 'danger' },
};

/** Las últimas altas guiadas, en curso, hechas y fallidas (`GET /v3/platform/onboarding`). */
export const OnboardingHistory = () => {
  const [page, setPage] = useState(0);
  const query = useOnboardingHistory({ limit: PAGE_SIZE, offset: page * PAGE_SIZE });
  const total = query.data?.total ?? 0;
  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
  const rows = query.data?.data ?? [];
  return (
    <Card>
      <h2 className="border-b border-outline px-4 py-3 text-sm font-semibold text-ink">Últimas altas</h2>
      {query.error ? (
        <ErrorState error={query.error} resource="El historial de altas" onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <div role="status" aria-label="Cargando el historial de altas" className="space-y-3 p-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState compact title="Todavía no hay altas guiadas" />
      ) : (
        <>
          <ul className="divide-y divide-outline">
            {rows.map((row) => (
              <li
                key={row.onboardingId}
                className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {row.distributorId ? (
                      <Link
                        to={`/distributors/${row.distributorId}`}
                        className="break-words font-medium text-ink hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        {row.companyName}
                      </Link>
                    ) : (
                      <span className="break-words font-medium text-ink">{row.companyName}</span>
                    )}
                    <Badge label={STATUS[row.status]} />
                  </p>
                  <p className="mt-0.5 break-words text-xs text-muted">
                    {row.slug} · plan {row.planCode} · {row.firstAdminEmail}
                    {row.status === 'failed' ? ` · ${failureText(row.error)}` : ''}
                  </p>
                </div>
                <p className="text-xs text-muted">
                  {formatDateTime(row.createdAt)} · {row.createdBy.name}
                </p>
              </li>
            ))}
          </ul>
          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between gap-2 border-t border-outline p-3 text-sm text-muted">
              <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>
                Anterior
              </Button>
              <span>
                Página {page + 1} de {lastPage + 1}
              </span>
              <Button size="sm" variant="secondary" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
                Siguiente
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
};
