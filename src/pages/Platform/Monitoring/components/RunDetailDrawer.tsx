import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Badge,
  Button,
  DetailList,
  Drawer,
  EmptyState,
  ErrorState,
  LoadingState,
  type DetailItem,
} from '../../../../common/components/ui';
import type { ProcessRunDetail, RunCompanyRow } from '../../../../services/api/types';
import { useProcessRun, useProcessRunCompanies } from '../../../../services/queries/processMonitor';
import { formatDateTime, formatTime } from '../../../../utils/format';
import { PROCESS_RUN_STATUS, PROCESS_RUN_TRIGGER, RUN_COMPANY_STATUS, labelOf } from '../../../../utils/statusLabels';
import { counterEntries, formatDuration } from '../../../Configuration/processMonitorRules';
import { isPausedRun } from '../monitoringRules';
import { traceUrl } from '../monitoringUrls';

interface Props {
  runId: string | null;
  onClose: () => void;
}

const countersText = (counters: Record<string, number>): string =>
  counterEntries(counters)
    .map((c) => `${c.label}: ${c.value}`)
    .join(' · ');

/** Cómo se disparó y, si alguien la pidió, quién: el nombre (o el correo) y nunca el id. */
const triggerValue = (run: ProcessRunDetail): ReactNode => {
  const trigger = PROCESS_RUN_TRIGGER[run.trigger];
  if (!run.requestedBy) return trigger;
  const user = run.requestedByUser;
  if (!user) return `${trigger} · la pidió: Usuario eliminado`;
  const name = user.fullName ?? user.email ?? 'un usuario sin nombre';
  return (
    <>
      <span className="block break-words">
        {trigger} · la pidió {name}
      </span>
      {user.email && user.email !== name && <span className="block break-all text-xs text-muted">{user.email}</span>}
    </>
  );
};

const runItems = (run: ProcessRunDetail): DetailItem[] => [
  { label: 'Inicio', value: formatDateTime(run.startedAt) },
  { label: 'Fin', value: run.finishedAt ? formatDateTime(run.finishedAt) : 'En curso' },
  { label: 'Duración', value: formatDuration(run.durationMs) },
  { label: 'Disparo', value: triggerValue(run) },
  { label: 'Instancia', value: run.instance, mono: true },
  { label: 'Traza', value: run.traceId ?? '—', mono: true },
  { label: 'Contadores', value: countersText(run.counters) || 'Sin contadores', wide: true },
  ...(run.companies
    ? [{ label: 'Empresas recorridas', value: countersText(run.companies) || 'Ninguna', wide: true }]
    : []),
];

const CompanyRow = ({ row }: { row: RunCompanyRow }) => (
  <li className="py-2.5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="min-w-0 truncate text-sm font-medium text-ink">{row.name ?? 'Empresa no vigente'}</p>
      <Badge label={labelOf(RUN_COMPANY_STATUS, row.status)} />
    </div>
    <p className="mt-0.5 text-xs text-muted">
      {formatTime(row.startedAt)} · {row.durationMs === null ? 'sin duración' : formatDuration(row.durationMs)}
      {countersText(row.counters) && ` · ${countersText(row.counters)}`}
    </p>
    {row.error && <p className="mt-1 break-words text-xs text-danger">{row.error}</p>}
  </li>
);

/**
 * El detalle de una corrida (`GET /v2/process-runs/:runId` y `…/companies` de la v3): tiempos, quién la disparó, contadores,
 * qué pasó con cada empresa y el error ya saneado por el back. «Ver traza» abre su línea de tiempo.
 */
export const RunDetailDrawer = ({ runId, onClose }: Props) => {
  const navigate = useNavigate();
  const run = useProcessRun(runId);
  const data = run.data;
  const companies = useProcessRunCompanies(runId, Boolean(data?.finishedAt));
  const traceId = data?.traceId;

  return (
    <Drawer
      open={runId !== null}
      onClose={onClose}
      size="lg"
      title={data?.title ?? 'Detalle de la corrida'}
      description={data ? `Corrida del ${formatDateTime(data.startedAt)}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
          {traceId && (
            <Button
              onClick={() => {
                onClose();
                navigate(traceUrl(traceId));
              }}
            >
              Ver traza
            </Button>
          )}
        </>
      }
    >
      {run.error ? (
        <ErrorState
          error={run.error}
          resource="La corrida"
          notFoundDescription="La corrida ya no está en el historial."
          onRetry={() => void run.refetch()}
        />
      ) : !data ? (
        <LoadingState label="Cargando la corrida…" />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              label={
                isPausedRun(data)
                  ? { text: 'Salteada (en pausa)', tone: 'warn' }
                  : labelOf(PROCESS_RUN_STATUS, data.status)
              }
            />
            {data.module && <span className="text-xs text-muted">{data.module}</span>}
          </div>
          <DetailList items={runItems(data)} />

          {data.error && (
            <section aria-label="Error de la corrida">
              <h3 className="text-xs font-medium text-muted">Error</h3>
              <p className="mt-1 break-words rounded-lg border border-danger bg-danger-soft px-3 py-2 text-sm text-danger">
                {data.error}
              </p>
              {data.errorFingerprint && (
                <p className="mt-1 font-mono text-xs text-muted">Huella: {data.errorFingerprint}</p>
              )}
            </section>
          )}

          <section aria-label="Empresas de la corrida">
            <h3 className="text-sm font-semibold text-ink">Por empresa</h3>
            {companies.error ? (
              <ErrorState
                error={companies.error}
                resource="Las empresas de la corrida"
                onRetry={() => void companies.refetch()}
              />
            ) : !companies.data ? (
              <LoadingState label="Cargando las empresas…" />
            ) : companies.data.items.length === 0 ? (
              <EmptyState
                compact
                title="Sin detalle por empresa"
                description="Esta corrida no recorrió empresas una por una."
              />
            ) : (
              <ul className="divide-y divide-outline">
                {companies.data.items.map((row) => (
                  <CompanyRow key={`${row.distributorId}:${row.startedAt}`} row={row} />
                ))}
              </ul>
            )}
          </section>

          {data.notifications.length > 0 && (
            <section aria-label="Avisos de la corrida">
              <h3 className="text-sm font-semibold text-ink">Avisos que generó</h3>
              <ul className="mt-1 space-y-1 text-xs text-ink-2">
                {data.notifications.map((n) => (
                  <li key={n.id}>
                    {formatDateTime(n.createdAt)} · {n.kind}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
};
