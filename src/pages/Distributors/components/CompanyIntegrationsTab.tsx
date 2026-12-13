import { Link } from 'react-router-dom';
import { Badge, Card, CardHeader, EmptyState, ErrorState, LoadingState } from '../../../common/components/ui';
import type { CompanyIntegrations } from '../../../services/api/types';
import { useCompanyIntegrations } from '../../../services/queries/platformIntegrations';
import { formatDateTime, formatNumber } from '../../../utils/format';
import type { Label } from '../../../utils/statusLabels';
import { INTEGRATION_OUTCOME, formatMs, operationLabel } from '../../Platform/Monitoring/integrationRules';
import { integrationUrl } from '../../Platform/Monitoring/monitoringUrls';

type MercadoPago = CompanyIntegrations['mercadopago'];

const CREDENTIAL: Record<MercadoPago['credentialStatus'], Label> = {
  ok: { text: 'Credencial aceptada', tone: 'success' },
  rejected: { text: 'Credencial rechazada', tone: 'danger' },
  not_configured: { text: 'Sin configurar', tone: 'neutral' },
};

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-xs font-medium text-muted">{label}</dt>
    <dd className="mt-0.5 text-[13.5px] text-ink">{children}</dd>
  </div>
);

const MercadoPagoCard = ({ account }: { account: MercadoPago }) => (
  <Card className="p-4 sm:p-6">
    <CardHeader
      title="Mercado Pago"
      subtitle="La cuenta con la que esta empresa cobra. Las credenciales no se muestran."
      badge={<Badge label={CREDENTIAL[account.credentialStatus]} />}
    />
    {!account.configured ? (
      <EmptyState
        compact
        title="Sin cuenta propia"
        description="Esta empresa no cargó su cuenta de Mercado Pago: no cobra online."
      />
    ) : (
      <div className="grid gap-4">
        {account.credentialStatus === 'rejected' && (
          <p role="alert" className="rounded-lg bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
            Mercado Pago rechazó la credencial de esta empresa en la última hora. Tiene que volver a cargarla: no afecta
            a las demás empresas.
          </p>
        )}
        <dl className="grid gap-x-6 gap-y-3.5 sm:grid-cols-3">
          <Row label="Verificada">{account.verifiedAt ? formatDateTime(account.verifiedAt) : 'Nunca'}</Row>
          <Row label="Último aviso recibido">
            {account.lastWebhookAt ? formatDateTime(account.lastWebhookAt) : 'Ninguno'}
          </Row>
          <Row label="Resultado del último aviso">
            {account.lastWebhookOutcome ? <Badge label={INTEGRATION_OUTCOME[account.lastWebhookOutcome]} /> : '—'}
          </Row>
        </dl>
        <section aria-label="Errores recientes" className="grid gap-2">
          <h3 className="text-sm font-semibold text-ink">Errores recientes</h3>
          {account.recentErrors.length === 0 ? (
            <p className="text-sm text-muted">Sin errores recientes.</p>
          ) : (
            <ul className="divide-y divide-outline">
              {account.recentErrors.map((event) => (
                <li key={event.eventId} className="grid gap-0.5 py-2.5">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink">
                    <span className="font-medium">{operationLabel(event.operation)}</span>
                    <Badge label={INTEGRATION_OUTCOME[event.outcome]} />
                    <span className="text-xs text-muted">
                      {formatDateTime(event.createdAt)}
                      {event.httpStatus !== null && ` · HTTP ${event.httpStatus}`}
                      {event.durationMs !== null && ` · ${formatMs(event.durationMs)}`}
                    </span>
                  </p>
                  {event.error && <p className="break-words text-xs text-danger">{event.error}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    )}
  </Card>
);

/** La cuenta de Mercado Pago de la empresa y cuánto usó de cada servicio en las últimas 24 horas. */
export const CompanyIntegrationsTab = ({ companyId }: { companyId: string }) => {
  const { data, isPending, error, refetch } = useCompanyIntegrations(companyId);
  if (error) return <ErrorState error={error} resource="Las integraciones" onRetry={() => void refetch()} />;
  if (isPending) return <LoadingState label="Cargando las integraciones…" />;
  return (
    <div className="grid gap-6">
      <MercadoPagoCard account={data.mercadopago} />
      <Card className="p-4 sm:p-6">
        <CardHeader title="Uso de los servicios" subtitle="Las últimas 24 horas, sólo de los servicios que usó." />
        {data.usage.length === 0 ? (
          <EmptyState
            compact
            title="Sin uso"
            description="Esta empresa no usó ningún servicio externo en las últimas 24 horas."
          />
        ) : (
          <ul className="divide-y divide-outline">
            {data.usage.map((item) => (
              <li key={item.integration} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <Link
                  to={integrationUrl(item.integration)}
                  className="text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  {item.label}
                </Link>
                <p className="text-xs tabular-nums text-muted">
                  {formatNumber(item.calls24h)} llamadas · {formatNumber(item.errors24h)} con error
                  {item.rejected24h > 0 && (
                    <span className="font-medium text-danger">
                      {' '}
                      · {formatNumber(item.rejected24h)} credenciales rechazadas
                    </span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};
