import type { GridColDef, GridPaginationModel } from '@mui/x-data-grid';
import { Eye } from 'lucide-react';
import { useMemo } from 'react';
import { Badge, DataTable, EmptyState, ErrorState, IdentityCell, RowActions } from '../../../../common/components/ui';
import type { LeadStatus, LeadSummary } from '../../../../services/api/leads';
import { formatDateTime } from '../../../../utils/format';
import { SOURCE_LABEL, STATUS_LABEL } from '../leadRules';

interface Props {
  rows: LeadSummary[];
  total: number;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  pagination: { model: GridPaginationModel; onChange: (model: GridPaginationModel) => void };
  onOpen: (lead: LeadSummary) => void;
}

const tone = (status: LeadStatus) =>
  status === 'discarded' ? 'danger' : status === 'customer' ? 'success' : status === 'new' ? 'info' : 'primary';

export const LeadsTable = ({ rows, total, loading, error, onRetry, pagination, onOpen }: Props) => {
  const columns = useMemo<GridColDef<LeadSummary>[]>(
    () => [
      {
        field: 'contactName',
        headerName: 'Contacto',
        flex: 1.4,
        minWidth: 210,
        renderCell: ({ row }) => (
          <IdentityCell
            title={row.contactName}
            subtitle={row.companyName ?? row.email ?? row.phone ?? 'Sin datos de contacto'}
            avatarName={row.contactName}
          />
        ),
      },
      { field: 'source', headerName: 'Origen', width: 150, valueGetter: ({ row }) => SOURCE_LABEL[row.source] },
      {
        field: 'status',
        headerName: 'Estado',
        width: 145,
        renderCell: ({ row }) => <Badge label={{ text: STATUS_LABEL[row.status], tone: tone(row.status) }} />,
      },
      {
        field: 'assignedTo',
        headerName: 'Responsable',
        flex: 1,
        minWidth: 150,
        valueGetter: ({ row }) => row.assignedTo?.name ?? 'Sin asignar',
      },
      {
        field: 'lastActivityAt',
        headerName: 'Actividad',
        width: 175,
        valueFormatter: ({ value }: { value: string }) => formatDateTime(value),
      },
      {
        field: 'actions',
        headerName: '',
        width: 64,
        sortable: false,
        renderCell: ({ row }) => (
          <RowActions
            rowLabel={row.contactName}
            actions={[{ label: 'Gestionar', icon: Eye, onClick: () => onOpen(row) }]}
          />
        ),
      },
    ],
    [onOpen],
  );
  if (error) return <ErrorState error={error} resource="Los leads" onRetry={onRetry} />;
  return (
    <DataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.leadId}
      loading={loading}
      pagination={{ model: pagination.model, onChange: pagination.onChange, total }}
      onRowClick={onOpen}
      label="leads"
      empty={
        <EmptyState
          title="No hay leads con estos filtros"
          description="Cuando llegue una consulta o cargues un lead manualmente, aparecerá acá."
        />
      }
    />
  );
};
