import { Activity, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Card, CardHeader, EmptyState, ErrorState, Select, Skeleton } from '../../../common/components/ui';
import { useUrlParam } from '../../../hooks';
import type { PlatformProcessV3, PlatformProcessesV3 } from '../../../services/api/types';
import { useAllPlatformCompanies } from '../../../services/queries/platformConsole';
import { useProcessSummary } from '../../../services/queries/processRuns';
import { formatDateTime, formatNumber } from '../../../utils/format';
import { ProcessCard } from '../../Configuration/components/ProcessCard';
import { ProcessRunsHistory } from '../../Configuration/components/ProcessRunsHistory';
import { formatPeriod, sortByAttention } from '../../Configuration/processMonitorRules';
import { CompanySelect } from '../components/CompanySelect';
import { healthEntries } from '../platformRules';
import { TrendBars } from './components/TrendBars';
import { formatRate, matchesModule, moduleOptions } from './monitoringRules';
import { processUrl } from './monitoringUrls';

/** Una fila por proceso: lleva a su ficha, con la salud de las empresas, la semana en barritas y lo que está en pausa. */
const ProcessRow = ({ process }: { process: PlatformProcessV3 }) => {
  const entries = healthEntries(process.health);
  const scope = [
    process.companies > 0 && `${formatNumber(process.companies)} ${process.companies === 1 ? 'empresa' : 'empresas'}`,
    process.global && 'corrida global',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li>
      <Link
        to={processUrl(process.process)}
        aria-label={`Ver la ficha de ${process.title}`}
        className="grid gap-2 rounded-lg px-2 py-3 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.1fr)_auto_auto_auto] sm:items-center sm:gap-4"
      >
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">{process.title}</p>
          <p className="text-xs text-muted">
            {process.module ? `${process.module} · ` : ''}
            {formatPeriod(process.expectedEverySeconds)}
            {scope && ` · ${scope}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {process.paused && <Badge label={{ text: 'En pausa', tone: 'warn' }} />}
          {process.pausedCompanies > 0 && (
            <Badge label={{ text: `En pausa: ${process.pausedCompanies} emp.`, tone: 'warn' }} />
          )}
          {process.openCircuits > 0 && (
            <Badge label={{ text: `Pausa automática: ${process.openCircuits}`, tone: 'danger' }} />
          )}
          {entries.length === 0 ? (
            <span className="text-xs text-muted">Sin corridas</span>
          ) : (
            entries.map((entry) => (
              <Badge key={entry.key} label={{ text: `${entry.label.text}: ${entry.count}`, tone: entry.label.tone }} />
            ))
          )}
        </div>
        <TrendBars points={process.trend7d} title={process.title} />
        <div className="text-xs text-muted sm:text-right">
          {process.alerts > 0 && !process.paused && (
            <p className="font-semibold text-danger">{process.alerts} con alerta</p>
          )}
          {process.failuresLast24h > 0 && <p>{process.failuresLast24h} fallas en 24 h</p>}
          <p>Éxito 7 días: {formatRate(process.slo.success7d)}</p>
          <p>{process.lastRunAt ? `Última: ${formatDateTime(process.lastRunAt)}` : 'Nunca corrió'}</p>
        </div>
        <ChevronRight aria-hidden="true" className="hidden h-4 w-4 text-muted sm:block" />
      </Link>
    </li>
  );
};

/** La salud de cada proceso por empresa (`GET /v2/process-runs/summary`), de todas o de la elegida. */
const CompanySummary = ({ companyId }: { companyId: string }) => {
  const { data, isPending, error, refetch } = useProcessSummary(companyId || undefined);
  const companies = useAllPlatformCompanies();
  // Las empresas llegan todas (de a páginas): una que no está es una dada de baja, no «otra».
  const nameOf = (id: string | null) => {
    if (!id) return 'Todas (global)';
    const found = companies.companies.find((c) => c.id === id);
    if (found) return found.name;
    return companies.loading ? 'Cargando…' : 'Empresa no vigente';
  };
  const items = sortByAttention(data?.items ?? []);

  if (error) return <ErrorState error={error} resource="El resumen de procesos" onRetry={() => void refetch()} />;
  if (isPending) {
    return (
      <div role="status" aria-label="Cargando procesos" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-40 w-full" />
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <EmptyState title="Sin procesos para mostrar" description="Todavía no corrió ningún proceso de esta empresa." />
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <li key={`${item.process}:${item.distributorId ?? ''}`}>
          <ProcessCard item={item} distributorName={companyId ? undefined : nameOf(item.distributorId)} />
        </li>
      ))}
    </ul>
  );
};

interface Props {
  data: PlatformProcessesV3;
  onOpenRun: (runId: string) => void;
}

/**
 * Los procesos uno por uno (cada fila lleva a su ficha), filtrados por módulo; abajo, la salud de cada empresa y el
 * historial de corridas, de todas o de la empresa elegida.
 */
export const ProcessesTab = ({ data, onOpenRun }: Props) => {
  const [companyId, setCompanyId] = useUrlParam('company', '');
  const [module, setModule] = useUrlParam('module', '');
  // Primero los que tienen alertas, después el resto en el orden de la API.
  const processes = data.items
    .filter((p) => matchesModule(p, module))
    .sort((a, b) => Number(b.alerts > 0 && !b.paused) - Number(a.alerts > 0 && !a.paused));

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <CardHeader
            title="Por proceso"
            subtitle={`Cuántas empresas hay en cada estado y cómo vino la semana. Actualizado el ${formatDateTime(data.generatedAt)}.`}
            icon={<Activity />}
          />
          <div className="w-full sm:w-64">
            <Select
              label="Módulo"
              value={module}
              onChange={(e) => setModule(e.target.value)}
              options={moduleOptions(data.items)}
            />
          </div>
        </div>
        {processes.length === 0 ? (
          <EmptyState
            title="Sin procesos"
            description={module ? 'Ningún proceso es de ese módulo.' : 'La API no devolvió ningún proceso.'}
          />
        ) : (
          <ul className="divide-y divide-outline">
            {processes.map((process) => (
              <ProcessRow key={process.process} process={process} />
            ))}
          </ul>
        )}
      </Card>

      <section className="min-w-0 space-y-4" aria-label="Por empresa">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <CardHeader
            title="Por empresa"
            subtitle="La última corrida de cada proceso, con lo que generó y cuándo toca la próxima."
            className=""
          />
          <div className="w-full sm:w-72">
            <CompanySelect value={companyId} onChange={setCompanyId} emptyLabel="Todas las empresas" />
          </div>
        </div>
        <CompanySummary companyId={companyId} />
      </section>

      <section className="min-w-0 space-y-4" aria-label="Historial de corridas">
        <CardHeader
          title="Historial de corridas"
          subtitle="Cada ejecución registrada, con su resultado y lo que generó. Tocá una para ver el detalle."
          className=""
        />
        <ProcessRunsHistory
          key={companyId}
          processes={data.items}
          distributorId={companyId || undefined}
          onOpenRun={onOpenRun}
        />
      </section>
    </div>
  );
};
