import { Search } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
} from '../../../common/components/ui';
import { useUrlParam } from '../../../hooks';
import { toApiError } from '../../../services/api/errors';
import type { TraceItem } from '../../../services/api/types';
import { useAllPlatformCompanies } from '../../../services/queries/platformConsole';
import { useTrace } from '../../../services/queries/processMonitor';
import { formatDateTime } from '../../../utils/format';
import type { Label } from '../../../utils/statusLabels';
import { traceIdError } from './monitoringRules';

const KIND: Record<TraceItem['kind'], Label> = {
  audit: { text: 'Acción', tone: 'info' },
  process_run: { text: 'Corrida', tone: 'neutral' },
  notification: { text: 'Aviso', tone: 'warn' },
};

/**
 * El buscador de trazas (`GET /v2/platform/traces/:traceId`): con el identificador de un pedido a la API o de una
 * corrida, la línea de tiempo de lo que dejó (acciones auditadas, corridas, avisos), lo más viejo primero.
 */
export const TraceTab = ({ onOpenRun }: { onOpenRun: (runId: string) => void }) => {
  const [traceId, setTraceId] = useUrlParam('trace', '');
  const [draft, setDraft] = useState(traceId);
  const [touched, setTouched] = useState(false);
  useEffect(() => setDraft(traceId), [traceId]);
  const invalid = traceIdError(draft.trim());
  const { data, error, isFetching, refetch } = useTrace(traceId);
  const companies = useAllPlatformCompanies();
  const companyName = (id: string | null) =>
    id === null ? 'Plataforma' : (companies.companies.find((c) => c.id === id)?.name ?? 'Empresa no vigente');

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (invalid) return;
    setTraceId(draft.trim());
  };

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-6">
        <CardHeader
          title="Buscar una traza"
          subtitle="Pegá el identificador que aparece en el detalle de una corrida, en la actividad o en un error."
          icon={<Search />}
        />
        <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-start" noValidate>
          <div className="min-w-0 flex-1">
            <Input
              label="Identificador de la traza"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Por ejemplo: c-3f9a1c2e"
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
              error={touched ? invalid : undefined}
            />
          </div>
          <Button type="submit" className="sm:mt-[22px]" loading={isFetching && traceId !== ''}>
            Buscar
          </Button>
        </form>
      </Card>

      {traceId === '' ? (
        <EmptyState
          title="Todavía no buscaste nada"
          description="Con el identificador vas a ver, en orden, todo lo que dejó ese pedido o esa corrida."
        />
      ) : error ? (
        toApiError(error).status === 404 ? (
          <EmptyState
            title="No hay nada con esa traza"
            description="Revisá que esté completa. Las trazas se guardan lo mismo que el historial: las más viejas ya no están."
          />
        ) : (
          <ErrorState error={error} resource="La traza" onRetry={() => void refetch()} />
        )
      ) : !data ? (
        <LoadingState label="Buscando la traza…" />
      ) : data.items.length === 0 ? (
        <EmptyState title="No hay nada con esa traza" description="Ese identificador no dejó registros." />
      ) : (
        <Card className="p-4 sm:p-6">
          <CardHeader
            title={`Traza ${data.traceId}`}
            subtitle={`${data.items.length} ${data.items.length === 1 ? 'registro' : 'registros'}, lo más viejo primero.`}
          />
          <ol className="divide-y divide-outline">
            {data.items.map((item, index) => (
              <li
                key={`${item.at}:${index}`}
                className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm text-ink">{item.summary}</p>
                  <p className="text-xs text-muted">
                    {formatDateTime(item.at)} · {companyName(item.distributorId)}
                    {item.link?.entity === 'process-run' && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          onClick={() => onOpenRun(item.link?.id ?? '')}
                          className="font-medium text-primary-strong hover:underline"
                        >
                          Ver la corrida
                        </button>
                      </>
                    )}
                  </p>
                </div>
                <Badge label={KIND[item.kind]} />
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
};
