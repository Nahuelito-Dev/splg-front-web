import type { GridPaginationModel } from '@mui/x-data-grid';
import { useMemo } from 'react';
import { Badge, DataTable, EmptyState, RowActions, type TableColumn } from '../../../common/components/ui';
import type { EmailOutboxItem } from '../../../services/api/types';
import { formatDateTime } from '../../../utils/format';
import { emailStatusLabel, nextAttemptText } from '../emailOutboxRules';

interface Props {
  rows: EmailOutboxItem[];
  total: number;
  loading: boolean;
  pagination: GridPaginationModel;
  onPaginationChange: (model: GridPaginationModel) => void;
  /** Hay filtros activos: un vacío significa «sin resultados». */
  filtered: boolean;
  now: number;
  onView: (item: EmailOutboxItem) => void;
}

/** Un renglón por correo; el destinatario siempre enmascarado. El motivo, los intentos y las acciones, en el detalle. */
export const FailedEmailsTable = ({
  rows,
  total,
  loading,
  pagination,
  onPaginationChange,
  filtered,
  now,
  onView,
}: Props) => {
  const columns = useMemo<TableColumn<EmailOutboxItem>[]>(
    () => [
      {
        field: 'typeLabel',
        headerName: 'Correo',
        kind: 'main',
        flex: 1.3,
        minWidth: 220,
        sortable: false,
        renderCell: ({ row }) => (
          <div className="min-w-0 py-1">
            <p className="truncate text-sm text-ink">{row.typeLabel}</p>
            <p className="truncate text-xs text-muted">{row.subject}</p>
          </div>
        ),
      },
      {
        field: 'createdAt',
        headerName: 'Encolado',
        kind: 'date',
        card: true,
        sortable: false,
        renderCell: ({ row }) => formatDateTime(row.createdAt),
      },
      {
        field: 'recipientMasked',
        headerName: 'Destinatario',
        flex: 1,
        minWidth: 160,
        card: true,
        sortable: false,
        renderCell: ({ row }) => <span className="truncate text-sm text-ink">{row.recipientMasked}</span>,
      },
      {
        field: 'status',
        headerName: 'Estado',
        kind: 'status',
        width: 200,
        sortable: false,
        renderCell: ({ row }) => {
          const next = row.status === 'pending' ? nextAttemptText(row.nextAttemptAt, now) : null;
          return (
            <div className="min-w-0 py-1">
              <Badge label={emailStatusLabel(row)} />
              {next && <p className="mt-0.5 truncate text-xs text-muted">{next}</p>}
            </div>
          );
        },
      },
      {
        field: 'actions',
        headerName: '',
        kind: 'actions',
        sortable: false,
        align: 'right',
        renderCell: ({ row }) => <RowActions rowLabel={`correo ${row.typeLabel}`} onView={() => onView(row)} />,
      },
    ],
    [onView, now],
  );

  return (
    <DataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      loading={loading}
      label="correos con problemas"
      pagination={{ model: pagination, onChange: onPaginationChange, total }}
      onRowClick={onView}
      empty={
        filtered ? (
          <EmptyState
            illustration="search"
            title="Sin resultados"
            description="Ningún correo coincide con los filtros elegidos."
          />
        ) : (
          <EmptyState
            illustration="done"
            title="No hay correos con problemas"
            description="Cuando un correo falle, quede reintentando o se descarte, va a aparecer acá."
          />
        )
      }
    />
  );
};
