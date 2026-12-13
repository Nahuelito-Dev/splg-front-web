import type { GridColDef, GridPaginationModel } from '@mui/x-data-grid';
import { useMemo, useState } from 'react';
import { Badge, Card, DataTable, EmptyState, ErrorState, Select, TableToolbar } from '../../../../common/components/ui';
import type { IntegrationEvent } from '../../../../services/api/types';
import { useIntegrationEvents } from '../../../../services/queries/platformIntegrations';
import { formatDateTime } from '../../../../utils/format';
import { INTEGRATION_EVENT_KIND, INTEGRATION_OUTCOME, formatMs, operationLabel } from '../integrationRules';

const PAGE_SIZE = 50;

const OUTCOME_OPTIONS = [
  { value: '', label: 'Todos' },
  ...(Object.keys(INTEGRATION_OUTCOME) as IntegrationEvent['outcome'][]).map((value) => ({
    value,
    label: INTEGRATION_OUTCOME[value].text,
  })),
];

const LINK_OPTIONS = [
  { value: '', label: 'Todos' },
  { value: 'unlinked', label: 'Sin vincular a una empresa' },
];

interface Props {
  integration: string;
  /** Desde cuándo (instante ISO), el mismo rango del detalle. */
  from: string;
  distributorId: string;
  /** Sólo Mercado Pago puede recibir avisos que no se vinculan a ninguna empresa. */
  canFilterUnlinked: boolean;
}

/** La bitácora de eventos de un servicio, paginada de a 50 contra la API, con filtro por resultado. */
export const IntegrationEventsLog = ({ integration, from, distributorId, canFilterUnlinked }: Props) => {
  const [outcome, setOutcome] = useState('');
  const [link, setLink] = useState('');
  const [pagination, setPagination] = useState<GridPaginationModel>({ page: 0, pageSize: PAGE_SIZE });
  const { data, isFetching, error, refetch } = useIntegrationEvents(integration, {
    from,
    distributorId: distributorId || undefined,
    outcome: outcome || undefined,
    linked: link === 'unlinked' ? false : undefined,
    limit: PAGE_SIZE,
    offset: pagination.page * PAGE_SIZE,
  });
  const backToFirst = () => setPagination({ page: 0, pageSize: PAGE_SIZE });

  const columns = useMemo<GridColDef<IntegrationEvent>[]>(
    () => [
      {
        field: 'createdAt',
        headerName: 'Fecha',
        width: 170,
        valueGetter: ({ row }) => formatDateTime(row.createdAt),
      },
      {
        field: 'operation',
        headerName: 'Operación',
        flex: 1.6,
        minWidth: 240,
        valueGetter: ({ row }) => operationLabel(row.operation),
        renderCell: ({ row }) => (
          <div className="min-w-0 leading-tight">
            <span className="block truncate font-semibold text-ink">{operationLabel(row.operation)}</span>
            {row.error && (
              <span className="block truncate text-[11.5px] text-danger" title={row.error}>
                {row.error}
              </span>
            )}
          </div>
        ),
      },
      {
        field: 'kind',
        headerName: 'Tipo',
        width: 170,
        valueGetter: ({ row }) => INTEGRATION_EVENT_KIND[row.kind] ?? row.kind,
      },
      {
        field: 'status',
        headerName: 'Resultado',
        width: 150,
        renderCell: ({ row }) => <Badge label={INTEGRATION_OUTCOME[row.outcome]} />,
      },
      {
        field: 'company',
        headerName: 'Empresa',
        flex: 1,
        minWidth: 160,
        valueGetter: ({ row }) => row.distributorName ?? (row.linked ? '—' : 'Sin vincular'),
      },
      {
        field: 'httpStatus',
        headerName: 'HTTP',
        width: 90,
        valueGetter: ({ row }) => row.httpStatus ?? '—',
      },
      {
        field: 'durationMs',
        headerName: 'Demora',
        width: 110,
        valueGetter: ({ row }) => formatMs(row.durationMs),
      },
    ],
    [],
  );

  return (
    <Card>
      <TableToolbar
        filters={
          <>
            <Select
              label="Resultado"
              value={outcome}
              onChange={(e) => {
                setOutcome(e.target.value);
                backToFirst();
              }}
              options={OUTCOME_OPTIONS}
            />
            {canFilterUnlinked && (
              <Select
                label="Vinculación"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  backToFirst();
                }}
                options={LINK_OPTIONS}
              />
            )}
          </>
        }
        resultCount={data?.total}
        noun={['evento', 'eventos']}
      />
      {error ? (
        <ErrorState error={error} resource="La bitácora de eventos" onRetry={() => void refetch()} />
      ) : (
        <DataTable
          rows={data?.items ?? []}
          columns={columns}
          getRowId={(row) => row.eventId}
          loading={isFetching}
          label="eventos"
          pagination={{ model: pagination, onChange: setPagination, total: data?.total ?? 0 }}
          empty={<EmptyState title="Sin eventos" description="No hay eventos registrados con esos filtros." />}
        />
      )}
    </Card>
  );
};
