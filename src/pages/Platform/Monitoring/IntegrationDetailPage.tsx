import { Activity } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DetailList,
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
  Select,
} from '../../../common/components/ui';
import { useCrumbLeaf } from '../../../common/components/Navbar/useCrumbLeaf';
import { useUrlParam } from '../../../hooks';
import { errorMessage } from '../../../services/api/errors';
import {
  useIntegrationDetail,
  useIntegrations,
  useProbeIntegration,
} from '../../../services/queries/platformIntegrations';
import { formatDateTime, formatNumber } from '../../../utils/format';
import { CompanySelect } from '../components/CompanySelect';
import { IntegrationChart } from './components/IntegrationChart';
import { IntegrationEventsLog } from './components/IntegrationEventsLog';
import {
  INTEGRATION_RANGES,
  INTEGRATION_STATE,
  bucketTotals,
  formatErrorRate,
  formatMs,
  isIntegrationRange,
  operationLabel,
  operationRows,
  rangeStart,
} from './integrationRules';
import { MONITORING_PATH } from './monitoringUrls';

const TH = 'px-3 py-2 text-left text-xs font-medium text-muted';
const TD = 'px-3 py-2 text-[13px] tabular-nums text-ink';

const ProbeResult = ({ result }: { result: NonNullable<ReturnType<typeof useProbeIntegration>['data']> }) => {
  const tone = !result.configured ? 'text-muted' : result.ok ? 'text-success' : 'text-danger';
  const text = !result.configured
    ? 'No se probó: falta cargar la configuración de este servicio.'
    : result.ok
      ? `El servicio respondió bien${result.durationMs === null ? '' : ` en ${formatMs(result.durationMs)}`}.`
      : `El sondeo falló${result.durationMs === null ? '' : ` a los ${formatMs(result.durationMs)}`}${result.error ? `: ${result.error}` : '.'}`;
  return (
    <p role="status" className={`break-words text-sm font-medium ${tone}`}>
      {text} <span className="font-normal text-muted">({formatDateTime(result.probedAt)})</span>
    </p>
  );
};

const HOUR_MS = 3_600_000;

/**
 * La hora en curso (en ms, redondeada), que avanza sola: con la ficha abierta mucho tiempo el rango se corre con el reloj
 * en vez de agrandarse hasta pasar el máximo que acepta el back.
 */
const useCurrentHour = (): number => {
  const [hour, setHour] = useState(() => Math.floor(Date.now() / HOUR_MS) * HOUR_MS);
  useEffect(() => {
    const id = window.setInterval(() => setHour(Math.floor(Date.now() / HOUR_MS) * HOUR_MS), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return hour;
};

/**
 * La ficha de un servicio externo (`GET /v3/platform/system/integrations/:integration`): estado y sondeo manual, llamadas y
 * fallas del período, el detalle por operación y por empresa, y la bitácora de eventos.
 */
export const IntegrationDetailPage = () => {
  const { integration } = useParams<{ integration: string }>();
  const navigate = useNavigate();
  const [rangeParam, setRange] = useUrlParam('range', '24h');
  const range = isIntegrationRange(rangeParam) ? rangeParam : '24h';
  const [companyId, setCompanyId] = useUrlParam('company', '');
  const summaries = useIntegrations();
  const summary = summaries.data?.items.find((item) => item.integration === integration);
  const hour = useCurrentHour();
  const from = useMemo(() => rangeStart(range, hour), [range, hour]);
  const detail = useIntegrationDetail(integration, { from, distributorId: companyId || undefined });
  const probe = useProbeIntegration();
  useCrumbLeaf(summary?.label, () => navigate(`${MONITORING_PATH}?tab=integrations`));

  const error = summaries.error ?? detail.error;
  if (error) {
    return (
      <PageContainer>
        <ErrorState
          error={error}
          resource="El servicio"
          notFoundDescription="Ese servicio no existe en la lista."
          onRetry={() => {
            void summaries.refetch();
            void detail.refetch();
          }}
        />
      </PageContainer>
    );
  }
  if (summaries.isPending || detail.isPending || !detail.data) {
    return (
      <PageContainer>
        <LoadingState fullPage label="Cargando el servicio…" />
      </PageContainer>
    );
  }
  if (!summary) {
    return (
      <PageContainer>
        <EmptyState title="El servicio no existe" description="Ese servicio no existe en la lista." />
      </PageContainer>
    );
  }

  const { series, byCompany, granularity } = detail.data;
  const operations = operationRows(series);
  const buckets = bucketTotals(series);

  return (
    <PageContainer stack>
      <PageHeader
        title={summary.label}
        eyebrow="Monitoreo · Integraciones"
        description="Se actualiza cada 30 segundos."
        badges={<Badge label={INTEGRATION_STATE[summary.state]} />}
        actions={
          summary.probeable && (
            <Button loading={probe.isPending} onClick={() => probe.mutate(summary.integration)}>
              Probar ahora
            </Button>
          )
        }
      />

      {probe.data && <ProbeResult result={probe.data} />}
      {probe.error && (
        <p role="alert" className="break-words rounded-lg bg-warn-soft px-4 py-2.5 text-sm font-medium text-warn">
          {errorMessage(probe.error)}
        </p>
      )}

      <Card className="p-4 sm:p-6">
        <DetailList
          className="sm:grid-cols-2 lg:grid-cols-4"
          items={[
            { label: 'Última llamada buena', value: summary.lastOkAt ? formatDateTime(summary.lastOkAt) : 'Nunca' },
            { label: 'Última falla', value: summary.lastErrorAt ? formatDateTime(summary.lastErrorAt) : 'Ninguna' },
            { label: 'Llamadas (15 min)', value: formatNumber(summary.calls15m) },
            { label: 'Tasa de error (15 min)', value: formatErrorRate(summary.errorRate15m) },
            ...(summary.lastError ? [{ label: 'Último error', value: summary.lastError, wide: true }] : []),
          ]}
        />
      </Card>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-56">
          <Select
            label="Período"
            value={range}
            onChange={(e) => setRange(e.target.value)}
            options={INTEGRATION_RANGES.map(({ value, label }) => ({ value, label }))}
          />
        </div>
        <div className="w-full sm:w-72">
          <CompanySelect value={companyId} onChange={setCompanyId} emptyLabel="Todas las empresas" />
        </div>
      </div>

      <Card className="p-4 sm:p-6">
        <CardHeader
          title="Llamadas y fallas"
          subtitle={`Por ${granularity === 'hour' ? 'hora' : 'día'}, sumando todas las operaciones.`}
          icon={<Activity />}
        />
        {buckets.length === 0 ? (
          <EmptyState title="Sin llamadas" description="No hubo llamadas a este servicio en el período." />
        ) : (
          <IntegrationChart points={buckets} granularity={granularity} />
        )}
      </Card>

      <Card className="p-4 sm:p-6">
        <CardHeader title="Por operación" subtitle="Qué se le pidió al servicio y cómo le fue a cada pedido." />
        {operations.length === 0 ? (
          <EmptyState title="Sin operaciones" description="No hubo llamadas en el período." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <caption className="sr-only">Llamadas por operación</caption>
              <thead>
                <tr className="border-b border-outline">
                  <th scope="col" className={TH}>
                    Operación
                  </th>
                  <th scope="col" className={TH}>
                    Llamadas
                  </th>
                  <th scope="col" className={TH}>
                    Errores
                  </th>
                  <th scope="col" className={TH}>
                    Plazos vencidos
                  </th>
                  <th scope="col" className={TH}>
                    Respaldos
                  </th>
                  <th scope="col" className={TH}>
                    Credenciales rechazadas
                  </th>
                  <th scope="col" className={TH}>
                    Demora media
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {operations.map((row) => (
                  <tr key={row.operation}>
                    <th scope="row" className={`${TD} text-left font-medium`}>
                      {operationLabel(row.operation)}
                    </th>
                    <td className={TD}>{formatNumber(row.calls)}</td>
                    <td className={TD}>{formatNumber(row.errors)}</td>
                    <td className={TD}>{formatNumber(row.timeouts)}</td>
                    <td className={TD}>{formatNumber(row.fallbacks)}</td>
                    <td className={TD}>{formatNumber(row.rejected)}</td>
                    <td className={TD}>{formatMs(row.avgMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {byCompany.length > 0 && (
        <Card className="p-4 sm:p-6">
          <CardHeader title="Por empresa" subtitle="Cuánto usó cada empresa este servicio y cuánto le falló." />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <caption className="sr-only">Llamadas por empresa</caption>
              <thead>
                <tr className="border-b border-outline">
                  <th scope="col" className={TH}>
                    Empresa
                  </th>
                  <th scope="col" className={TH}>
                    Llamadas
                  </th>
                  <th scope="col" className={TH}>
                    Errores
                  </th>
                  <th scope="col" className={TH}>
                    Plazos vencidos
                  </th>
                  <th scope="col" className={TH}>
                    Respaldos
                  </th>
                  <th scope="col" className={TH}>
                    Credenciales rechazadas
                  </th>
                  <th scope="col" className={TH}>
                    p95
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {byCompany.map((row) => (
                  <tr key={row.distributorId}>
                    <th scope="row" className={`${TD} text-left font-medium`}>
                      <Link
                        to={`/distributors/${row.distributorId}?tab=integrations`}
                        className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        {row.name ?? 'Empresa sin nombre'}
                      </Link>
                    </th>
                    <td className={TD}>{formatNumber(row.calls)}</td>
                    <td className={TD}>{formatNumber(row.errors)}</td>
                    <td className={TD}>{formatNumber(row.timeouts)}</td>
                    <td className={TD}>{formatNumber(row.fallbacks)}</td>
                    <td className={TD}>{formatNumber(row.rejected)}</td>
                    <td className={TD}>{formatMs(row.p95Ms)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <section className="min-w-0 space-y-4" aria-label="Bitácora de eventos">
        <CardHeader
          title="Bitácora de eventos"
          subtitle="Lo que pasó con cada llamada que falló, usó un respaldo o llegó como aviso. Los textos de error ya vienen sin claves ni datos personales."
          className=""
        />
        <IntegrationEventsLog
          key={`${summary.integration}:${range}:${companyId}`}
          integration={summary.integration}
          from={from}
          distributorId={companyId}
          canFilterUnlinked={summary.integration === 'mercadopago'}
        />
      </section>
    </PageContainer>
  );
};
