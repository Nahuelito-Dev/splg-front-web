import { CirclePause, CirclePlay, Play } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DetailList,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
} from '../../../common/components/ui';
import { useCrumbLeaf } from '../../../common/components/Navbar/useCrumbLeaf';
import { errorMessage } from '../../../services/api/errors';
import type { ProcessKey } from '../../../services/api/processMonitor';
import type { ProcessDetail } from '../../../services/api/types';
import { useProcessDetail, useResumeProcess, useRunProcess } from '../../../services/queries/processMonitor';
import { formatDateTime } from '../../../utils/format';
import { confirm, notify } from '../../../utils/notifications';
import { PROCESS_HEALTH, labelOf } from '../../../utils/statusLabels';
import { formatPeriod } from '../../Configuration/processMonitorRules';
import { CompanyMatrix } from './components/CompanyMatrix';
import { PauseModal, type PauseTarget } from './components/PauseModal';
import { ProcessSeriesChart } from './components/ProcessSeriesChart';
import { RunDetailDrawer } from './components/RunDetailDrawer';
import { RunsList } from './components/RunsList';
import { SloCard } from './components/SloCard';
import { MONITORING_PATH } from './monitoringUrls';

const PauseNotice = ({ control }: { control: NonNullable<ProcessDetail['control']> }) => (
  <section
    role="status"
    aria-label="Proceso en pausa"
    className="rounded-lg border border-warn bg-warn-soft px-4 py-3 text-sm text-ink"
  >
    <p className="font-semibold text-warn">
      En pausa {control.until ? `hasta el ${formatDateTime(control.until)}` : 'hasta que se reanude'}
    </p>
    <p className="mt-0.5 break-words">Motivo: {control.reason}</p>
    <p className="mt-0.5 break-words text-ink-2">
      {control.publicMessage
        ? `Lo que lee la empresa: «${control.publicMessage}»`
        : 'Sin mensaje para la empresa: sólo ve que el módulo está en pausa.'}
    </p>
    <p className="mt-0.5 text-xs text-muted">Desde el {formatDateTime(control.updatedAt)}</p>
  </section>
);

/**
 * La ficha de un proceso automático (`GET /v3/platform/processes/:process`): salud, cada cuánto corre y cuándo toca,
 * objetivo de servicio, el estado en cada empresa, los últimos 30 días y sus corridas. Desde acá se corre a mano, se
 * pausa y se reanuda.
 */
export const ProcessDetailPage = () => {
  const { process: processParam } = useParams<{ process: string }>();
  const navigate = useNavigate();
  const processKey = processParam as ProcessKey | undefined;
  const { data, isPending, error, refetch } = useProcessDetail(processKey);
  const run = useRunProcess();
  const resume = useResumeProcess();
  const [pauseTarget, setPauseTarget] = useState<PauseTarget | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  useCrumbLeaf(data?.title, () => navigate(`${MONITORING_PATH}?tab=processes`));

  if (error) {
    return (
      <PageContainer>
        <ErrorState
          error={error}
          resource="El proceso"
          notFoundDescription="Ese proceso no existe en el catálogo."
          onRetry={() => void refetch()}
        />
      </PageContainer>
    );
  }
  if (isPending || !data) {
    return (
      <PageContainer>
        <LoadingState fullPage label="Cargando el proceso…" />
      </PageContainer>
    );
  }

  const paused = Boolean(data.control?.paused);
  const { title } = data;

  const runNow = async () => {
    const confirmed = await confirm({
      title: `¿Correr «${title}» ahora?`,
      text: 'Corre una vez, fuera de su horario. Queda registrado quién lo pidió.',
      confirmText: 'Correr ahora',
    });
    if (!confirmed) return;
    run.mutate(
      { process: data.process, body: {} },
      {
        onSuccess: (accepted) => {
          notify.success(`«${title}» está corriendo`);
          setRunId(accepted.runId);
        },
        onError: (e) => notify.warn(errorMessage(e)),
      },
    );
  };

  const resumeAll = async () => {
    const confirmed = await confirm({
      title: `¿Reanudar «${title}»?`,
      text: 'Vuelve a correr en su próximo horario para todas las empresas.',
      confirmText: 'Reanudar',
    });
    if (!confirmed) return;
    resume.mutate(
      { process: data.process },
      {
        onSuccess: () => notify.success(`«${title}» reanudado`),
        onError: (e) => notify.warn(errorMessage(e)),
      },
    );
  };

  return (
    <PageContainer stack>
      <PageHeader
        title={title}
        eyebrow={data.module ? `Monitoreo · ${data.module}` : 'Monitoreo'}
        description={`Corre ${formatPeriod(data.periodSeconds)}${data.perCompany ? ', empresa por empresa' : ', una vez para toda la plataforma'}. Se actualiza cada 30 segundos.`}
        badges={
          <>
            <Badge label={labelOf(PROCESS_HEALTH, data.health)} />
            {paused && <Badge label={{ text: 'En pausa', tone: 'warn' }} />}
          </>
        }
        actions={
          <>
            {data.pausable &&
              (paused ? (
                <Button
                  variant="secondary"
                  icon={<CirclePlay aria-hidden="true" className="h-4 w-4" />}
                  loading={resume.isPending}
                  onClick={() => void resumeAll()}
                >
                  Reanudar
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  icon={<CirclePause aria-hidden="true" className="h-4 w-4" />}
                  onClick={() => setPauseTarget({ process: data.process, processTitle: title })}
                >
                  Pausar
                </Button>
              ))}
            {data.manualRun !== 'no' && (
              <Button
                icon={<Play aria-hidden="true" className="h-4 w-4" />}
                loading={run.isPending}
                blockedReason={paused ? 'El proceso está en pausa: reanudalo primero' : undefined}
                onClick={() => void runNow()}
              >
                Correr ahora
              </Button>
            )}
          </>
        }
      />

      {data.control?.paused && <PauseNotice control={data.control} />}

      <Card className="p-4 sm:p-6">
        <DetailList
          className="sm:grid-cols-2 lg:grid-cols-4"
          items={[
            { label: 'Última corrida', value: data.lastRunAt ? formatDateTime(data.lastRunAt) : 'Nunca corrió' },
            { label: 'Última correcta', value: data.lastOkAt ? formatDateTime(data.lastOkAt) : 'Nunca' },
            {
              label: 'Próxima esperada',
              value: paused ? 'En pausa' : data.nextExpectedAt ? formatDateTime(data.nextExpectedAt) : '—',
            },
            {
              label: 'Empresas',
              value: data.perCompany
                ? `${data.pausedCompanies} en pausa · ${data.openCircuits} en pausa automática`
                : 'No recorre empresas',
            },
          ]}
        />
      </Card>

      <SloCard slo={data.slo} />

      {data.perCompany && (
        <section className="min-w-0 space-y-4" aria-label="Por empresa">
          <CardHeader
            title="Por empresa"
            subtitle="Primero las que fallan. Una empresa que falla o está en pausa no frena a las demás."
            className=""
          />
          <CompanyMatrix process={data} onPause={setPauseTarget} onRunAccepted={setRunId} />
        </section>
      )}

      <Card className="p-4 sm:p-6">
        <CardHeader title="Últimos 30 días" subtitle="Corridas por día según cómo terminaron, y cuánto tardaron." />
        <ProcessSeriesChart points={data.series30d} />
      </Card>

      <Card className="p-4 sm:p-6">
        <CardHeader title="Últimas corridas" subtitle="Tocá una para ver el detalle, las empresas y su traza." />
        <RunsList runs={data.lastRuns} onOpen={setRunId} />
      </Card>

      <PauseModal target={pauseTarget} onClose={() => setPauseTarget(null)} />
      <RunDetailDrawer runId={runId} onClose={() => setRunId(null)} />
    </PageContainer>
  );
};
