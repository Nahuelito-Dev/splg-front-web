import type { GridColDef, GridPaginationModel } from '@mui/x-data-grid';
import { CirclePause, CirclePlay, RotateCcw, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  IdentityCell,
  ResponsiveTable,
  RowActions,
  Select,
  TableToolbar,
} from '../../../../common/components/ui';
import { errorMessage } from '../../../../services/api/errors';
import type { ProcessCompanyRow, ProcessDetail } from '../../../../services/api/types';
import {
  useProcessCompanies,
  useResetProcessCircuit,
  useResumeProcess,
  useRunProcess,
} from '../../../../services/queries/processMonitor';
import { formatDateTime } from '../../../../utils/format';
import { confirm, notify } from '../../../../utils/notifications';
import { PROCESS_COMPANY_STATE, labelOf } from '../../../../utils/statusLabels';
import { companyRowActions, formatCountdown } from '../monitoringRules';
import type { PauseTarget } from './PauseModal';

interface Props {
  process: ProcessDetail;
  onPause: (target: PauseTarget) => void;
  /** Una corrida pedida a mano: la ficha abre su detalle. */
  onRunAccepted: (runId: string) => void;
}

const STATE_OPTIONS = [
  { value: '', label: 'Todos' },
  ...(Object.keys(PROCESS_COMPANY_STATE) as ProcessCompanyRow['state'][]).map((value) => ({
    value,
    label: PROCESS_COMPANY_STATE[value].text,
  })),
];

/** El reloj de la cuenta regresiva: sólo anda mientras hay algún cortacircuito abierto a la vista. */
const useSecondClock = (active: boolean): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
};

/**
 * El proceso en cada empresa (`GET /v3/platform/processes/:process/companies`): estado, última correcta, fallas
 * seguidas y la cuenta regresiva de la pausa automática, con las acciones por fila (reintentar, pausar o reanudar y
 * cerrar el cortacircuito), cada una con su confirmación.
 */
export const CompanyMatrix = ({ process, onPause, onRunAccepted }: Props) => {
  const [state, setState] = useState<ProcessCompanyRow['state'] | ''>('');
  const [pagination, setPagination] = useState<GridPaginationModel>({ page: 0, pageSize: 25 });
  const { data, isFetching, error, refetch } = useProcessCompanies(process.process, {
    status: state || undefined,
    limit: pagination.pageSize,
    offset: pagination.page * pagination.pageSize,
  });
  const run = useRunProcess();
  const resume = useResumeProcess();
  const reset = useResetProcessCircuit();
  const rows = useMemo(() => data?.items ?? [], [data]);
  const now = useSecondClock(rows.some((row) => row.circuitOpenUntil !== null));
  const processPaused = Boolean(process.control?.paused);
  const { title } = process;

  const { columns, renderCard } = useMemo(() => {
    const retry = async (row: ProcessCompanyRow) => {
      const confirmed = await confirm({
        title: `¿Reintentar «${title}» para ${row.name}?`,
        text: 'Corre ahora sólo para esta empresa. Queda registrado quién lo pidió.',
        confirmText: 'Reintentar',
      });
      if (!confirmed) return;
      run.mutate(
        { process: process.process, body: { distributorId: row.distributorId } },
        {
          onSuccess: (accepted) => {
            notify.success(`Reintento pedido para ${row.name}`);
            onRunAccepted(accepted.runId);
          },
          onError: (e) => notify.warn(errorMessage(e)),
        },
      );
    };
    const resumeCompany = async (row: ProcessCompanyRow) => {
      const confirmed = await confirm({
        title: `¿Reanudar «${title}» para ${row.name}?`,
        text: 'Vuelve a correr para esta empresa en la próxima corrida.',
        confirmText: 'Reanudar',
      });
      if (!confirmed) return;
      resume.mutate(
        { process: process.process, distributorId: row.distributorId },
        {
          onSuccess: () => notify.success(`«${title}» reanudado para ${row.name}`),
          onError: (e) => notify.warn(errorMessage(e)),
        },
      );
    };
    const resetCircuit = async (row: ProcessCompanyRow) => {
      const confirmed = await confirm({
        title: `¿Cerrar la pausa automática de ${row.name}?`,
        text: 'El proceso vuelve a intentar con esta empresa en la próxima corrida, sin esperar a que venza la pausa.',
        confirmText: 'Cerrar la pausa',
      });
      if (!confirmed) return;
      reset.mutate(
        { process: process.process, distributorId: row.distributorId },
        {
          onSuccess: () => notify.success(`Pausa automática cerrada para ${row.name}`),
          onError: (e) => notify.warn(errorMessage(e)),
        },
      );
    };

    const identity = (row: ProcessCompanyRow) => {
      const note = row.lastError
        ? row.lastError
        : row.moduleEnabled === false
          ? 'Sin el módulo habilitado'
          : row.moduleOn === false
            ? 'Módulo apagado por la empresa'
            : undefined;
      return (
        <IdentityCell
          title={row.name}
          subtitle={note}
          subtitleTone={row.lastError ? 'danger' : undefined}
          avatarName={row.name}
          wrapTitle
        />
      );
    };
    const stateCell = (row: ProcessCompanyRow) => {
      const countdown = formatCountdown(row.circuitOpenUntil, now);
      return (
        <div className="leading-tight">
          <Badge label={labelOf(PROCESS_COMPANY_STATE, row.state)} />
          {countdown && <span className="mt-0.5 block text-[11.5px] text-muted">Reintenta sola {countdown}</span>}
          {row.pause?.until && (
            <span className="mt-0.5 block text-[11.5px] text-muted">Hasta {formatDateTime(row.pause.until)}</span>
          )}
        </div>
      );
    };
    const lastOk = (row: ProcessCompanyRow) => (row.lastOkAt ? formatDateTime(row.lastOkAt) : 'Nunca');
    const failures = (row: ProcessCompanyRow) => (
      <span className={row.consecutiveFailures > 0 ? 'font-semibold text-danger' : 'text-ink-2'}>
        {row.consecutiveFailures}
      </span>
    );
    const rowActions = (row: ProcessCompanyRow) => {
      const can = companyRowActions(row, {
        manualRun: process.manualRun,
        pausable: process.pausable,
        perCompany: process.perCompany,
        paused: processPaused,
      });
      const company = { id: row.distributorId, name: row.name };
      return (
        <RowActions
          rowLabel={row.name}
          actions={[
            ...(can.retry
              ? [
                  {
                    label: 'Reintentar',
                    icon: RotateCcw,
                    onClick: () => void retry(row),
                    blockedReason: can.retryBlocked,
                  },
                ]
              : []),
            ...(can.resetCircuit
              ? [{ label: 'Cerrar la pausa automática', icon: ShieldCheck, onClick: () => void resetCircuit(row) }]
              : []),
            ...(can.resume ? [{ label: 'Reanudar', icon: CirclePlay, onClick: () => void resumeCompany(row) }] : []),
            ...(can.pause
              ? [
                  {
                    label: 'Pausar',
                    icon: CirclePause,
                    onClick: () => onPause({ process: process.process, processTitle: title, company }),
                  },
                ]
              : []),
          ]}
        />
      );
    };

    const tableColumns: GridColDef<ProcessCompanyRow>[] = [
      {
        field: 'name',
        headerName: 'Empresa',
        flex: 1.4,
        minWidth: 260,
        renderCell: ({ row }) => identity(row),
      },
      { field: 'state', headerName: 'Estado', width: 190, renderCell: ({ row }) => stateCell(row) },
      { field: 'lastOkAt', headerName: 'Última correcta', width: 170, valueGetter: ({ row }) => lastOk(row) },
      {
        field: 'consecutiveFailures',
        headerName: 'Fallas seguidas',
        width: 130,
        renderCell: ({ row }) => failures(row),
      },
      {
        field: 'actions',
        headerName: 'Acciones',
        width: 150,
        sortable: false,
        renderCell: ({ row }) => rowActions(row),
      },
    ];
    // En el celular el nombre va a todo el ancho y el estado debajo: al lado no le dejaría lugar.
    const card = (row: ProcessCompanyRow) => (
      <div className="min-w-0 space-y-2">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">{identity(row)}</div>
          <div className="-my-1 shrink-0">{rowActions(row)}</div>
        </div>
        {stateCell(row)}
        <p className="text-xs text-muted">
          Última correcta: {lastOk(row)} · Fallas seguidas: {failures(row)}
        </p>
      </div>
    );
    return { columns: tableColumns, renderCard: card };
    // Las mutaciones cambian de identidad en cada render: las columnas dependen de lo que muestran.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, process.process, process.manualRun, process.pausable, process.perCompany, processPaused, title]);

  return (
    <Card>
      <TableToolbar
        filters={
          <Select
            label="Estado"
            value={state}
            onChange={(e) => {
              setState(e.target.value as ProcessCompanyRow['state'] | '');
              setPagination((p) => ({ ...p, page: 0 }));
            }}
            options={STATE_OPTIONS}
          />
        }
        resultCount={data?.total}
        noun={['empresa', 'empresas']}
      />
      {error ? (
        <ErrorState error={error} resource="El estado por empresa" onRetry={() => void refetch()} />
      ) : (
        <ResponsiveTable
          rows={rows}
          columns={columns}
          renderCard={renderCard}
          getRowId={(row) => row.distributorId}
          loading={isFetching && !data}
          label="empresas"
          pagination={{ model: pagination, onChange: setPagination, total: data?.total ?? 0 }}
          empty={
            <EmptyState
              title={state ? 'Ninguna empresa en ese estado' : 'Sin empresas'}
              description={
                state ? 'Probá con otro estado o quitá el filtro.' : 'Ninguna empresa vigente corre este proceso.'
              }
            />
          }
        />
      )}
    </Card>
  );
};
