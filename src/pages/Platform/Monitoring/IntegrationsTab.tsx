import { ChevronRight, Plug } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Card, CardHeader, EmptyState } from '../../../common/components/ui';
import { useMinuteClock } from '../../../hooks/useMinuteClock';
import type { IntegrationSummary } from '../../../services/api/types';
import { formatDateTime, formatNumber } from '../../../utils/format';
import { INTEGRATION_STATE, formatAgo, formatErrorRate, formatMs, sortIntegrations } from './integrationRules';
import { integrationUrl } from './monitoringUrls';

/** «hace 5m» con la fecha completa al pasar el mouse; sin dato, el guion. */
const When = ({ iso, now, empty }: { iso: string | null; now: number; empty: string }) =>
  iso ? (
    <time dateTime={iso} title={formatDateTime(iso)}>
      {formatAgo(iso, now)}
    </time>
  ) : (
    <span>{empty}</span>
  );

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div>
    <dt className="text-[11px] text-muted">{label}</dt>
    <dd className="text-[13px] font-medium tabular-nums text-ink">{value}</dd>
  </div>
);

const IntegrationRow = ({ item, now }: { item: IntegrationSummary; now: number }) => {
  const silent = item.state === 'unknown' || item.state === 'not_configured';
  return (
    <li>
      <Link
        to={integrationUrl(item.integration)}
        aria-label={`Ver la ficha de ${item.label}`}
        className="grid gap-3 rounded-lg px-2 py-3 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.6fr)_auto] lg:items-center lg:gap-4"
      >
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium text-ink">{item.label}</p>
          <Badge label={INTEGRATION_STATE[item.state]} />
        </div>
        <div className="min-w-0 space-y-0.5 text-xs text-muted">
          <p>
            Última buena: <When iso={item.lastOkAt} now={now} empty="nunca" />
          </p>
          <p>
            Última falla: <When iso={item.lastErrorAt} now={now} empty="ninguna" />
          </p>
          {item.lastError && (
            <p className="break-words text-danger" title={item.lastError}>
              {item.lastError}
            </p>
          )}
        </div>
        {silent ? (
          <p className="text-xs text-muted">
            {item.state === 'not_configured'
              ? 'Falta cargar su configuración: no se llama a este servicio.'
              : 'Todavía no hubo llamadas ni sondeos.'}
          </p>
        ) : (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-5">
            <Stat label="Llamadas" value={formatNumber(item.calls15m)} />
            <Stat label="Tasa de error" value={formatErrorRate(item.errorRate15m)} />
            <Stat label="p95" value={formatMs(item.p95Ms15m)} />
            <Stat label="Respaldos" value={formatNumber(item.fallbacks15m)} />
            <Stat label="Empresas con errores" value={formatNumber(item.companiesWithErrors)} />
          </dl>
        )}
        <ChevronRight aria-hidden="true" className="hidden h-4 w-4 text-muted lg:block" />
      </Link>
    </li>
  );
};

/** Una fila por servicio externo (`GET /v3/platform/system/integrations`): las caídas primero, cada una lleva a su ficha. */
export const IntegrationsTab = ({ items }: { items: IntegrationSummary[] }) => {
  const now = useMinuteClock();
  return (
    <Card className="p-4 sm:p-6">
      <CardHeader
        title="Servicios externos"
        subtitle="Cómo les fue en los últimos 15 minutos a los servicios de los que depende la plataforma."
        icon={<Plug />}
      />
      {items.length === 0 ? (
        <EmptyState title="Sin servicios" description="La API no devolvió ningún servicio externo." />
      ) : (
        <ul className="divide-y divide-outline">
          {sortIntegrations(items).map((item) => (
            <IntegrationRow key={item.integration} item={item} now={now} />
          ))}
        </ul>
      )}
    </Card>
  );
};
