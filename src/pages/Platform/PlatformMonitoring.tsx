import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { ErrorState, LoadingState, PageContainer, PageHeader, Tabs, tabPanelProps } from '../../common/components/ui';
import { useUrlParam } from '../../hooks';
import { usePlatformProcesses } from '../../services/queries/platformConsole';
import { useIntegrations } from '../../services/queries/platformIntegrations';
import { RunDetailDrawer } from './Monitoring/components/RunDetailDrawer';
import { attentionOf } from './Monitoring/integrationRules';
import { IntegrationsTab } from './Monitoring/IntegrationsTab';
import { attentionItems } from './Monitoring/monitoringRules';
import { ProcessesTab } from './Monitoring/ProcessesTab';
import { SummaryTab } from './Monitoring/SummaryTab';
import { TraceTab } from './Monitoring/TraceTab';

const TABS_ID = 'platform-monitoring';
type TabId = 'summary' | 'processes' | 'integrations' | 'trace';
const isTab = (value: string): value is TabId =>
  value === 'summary' || value === 'processes' || value === 'integrations' || value === 'trace';

/**
 * Monitoreo de la plataforma: el resumen de lo que pide atención, los procesos automáticos uno por uno (cada uno con su
 * ficha), la salud de los servicios externos y el buscador de trazas.
 */
export const PlatformMonitoring = () => {
  const [tabParam, setTab] = useUrlParam('tab', 'summary');
  const tab: TabId = isTab(tabParam) ? tabParam : 'summary';
  const [runId, setRunId] = useState<string | null>(null);
  const { data, isPending, error, refetch } = usePlatformProcesses();
  const integrations = useIntegrations();
  const attention = data ? attentionItems(data.items).length : null;
  const integrationAttention = integrations.data ? attentionOf(integrations.data.items) : null;

  return (
    <PageContainer stack>
      <PageHeader
        title="Monitoreo"
        description="Cómo les va a las tareas que el sistema ejecuta solo, en todas las distribuidoras. Se actualiza cada 30 segundos."
      />

      {data && data.alerts > 0 && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger"
        >
          <TriangleAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
          {data.alerts === 1
            ? '1 proceso necesita atención: está atrasado, falló o quedó colgado.'
            : `${data.alerts} procesos necesitan atención: están atrasados, fallaron o quedaron colgados.`}
        </div>
      )}

      <Tabs
        label="Secciones del monitoreo"
        idPrefix={TABS_ID}
        value={tab}
        onChange={setTab}
        items={[
          { id: 'summary', label: 'Resumen', count: attention, tone: attention ? 'danger' : undefined },
          { id: 'processes', label: 'Procesos', count: data?.items.length ?? null },
          {
            id: 'integrations',
            label: 'Integraciones',
            count: integrationAttention ? integrationAttention.count : integrations.data ? 0 : null,
            tone: integrationAttention?.count ? integrationAttention.tone : undefined,
          },
          { id: 'trace', label: 'Traza' },
        ]}
      />

      <div {...tabPanelProps(TABS_ID, tab)} className="min-w-0">
        {tab === 'trace' ? (
          <TraceTab onOpenRun={setRunId} />
        ) : tab === 'integrations' ? (
          integrations.error ? (
            <ErrorState
              error={integrations.error}
              resource="Los servicios externos"
              onRetry={() => void integrations.refetch()}
            />
          ) : integrations.isPending ? (
            <LoadingState fullPage label="Cargando los servicios…" />
          ) : (
            <IntegrationsTab items={integrations.data.items} />
          )
        ) : error ? (
          <ErrorState error={error} resource="Los procesos automáticos" onRetry={() => void refetch()} />
        ) : isPending ? (
          <LoadingState fullPage label="Cargando los procesos…" />
        ) : tab === 'summary' ? (
          <SummaryTab processes={data.items} />
        ) : (
          <ProcessesTab data={data} onOpenRun={setRunId} />
        )}
      </div>

      <RunDetailDrawer runId={runId} onClose={() => setRunId(null)} />
    </PageContainer>
  );
};
