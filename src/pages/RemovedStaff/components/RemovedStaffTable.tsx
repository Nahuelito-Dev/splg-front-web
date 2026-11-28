import type { GridColDef, GridPaginationModel } from '@mui/x-data-grid';
import { useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button, DataTable, EmptyState, IdentityCell } from '../../../common/components/ui';
import type { RemovedUser } from '../../../services/api/users';
import { formatDateTime } from '../../../utils/format';
import { REMOVED_ROLE_LABELS, restoreBlockedMessage } from '../staffRemoval';

interface Props {
  rows: RemovedUser[];
  total: number;
  loading: boolean;
  /** Hay una búsqueda o un filtro activo: un vacío significa "sin resultados". */
  filtered?: boolean;
  pagination: GridPaginationModel;
  onPaginationChange: (model: GridPaginationModel) => void;
  onRestore: (user: RemovedUser) => void;
  /** La baja que se está restaurando: su botón queda en carga y no admite otro pedido. */
  restoringId?: string | null;
  /** Por qué restaurar no se puede hoy para nadie (modo soporte de sólo lectura). */
  restoreBlockedReason?: string;
}

export const RemovedStaffTable = ({
  rows,
  total,
  loading,
  filtered = false,
  pagination,
  onPaginationChange,
  onRestore,
  restoringId = null,
  restoreBlockedReason,
}: Props) => {
  const columns = useMemo<GridColDef<RemovedUser>[]>(
    () => [
      {
        field: 'name',
        headerName: 'Persona',
        flex: 1.4,
        minWidth: 220,
        valueGetter: ({ row }) => row.fullName ?? '',
        renderCell: ({ row }) => (
          <IdentityCell
            title={row.fullName ?? 'Sin nombre'}
            subtitle={row.email ?? row.phoneNumber ?? undefined}
            avatarName={row.fullName ?? '?'}
            photo={{ kind: 'user', id: row.id, url: row.photoUrl }}
          />
        ),
      },
      {
        field: 'role',
        headerName: 'Rol',
        width: 140,
        valueGetter: ({ row }) => REMOVED_ROLE_LABELS[row.role],
      },
      {
        field: 'removedAt',
        headerName: 'Dada de baja',
        flex: 1,
        minWidth: 190,
        valueGetter: ({ row }) =>
          `${formatDateTime(row.removedAt)}${row.removedBy?.fullName ? ` · por ${row.removedBy.fullName}` : ''}`,
      },
      {
        field: 'actions',
        headerName: '',
        width: 150,
        sortable: false,
        align: 'right',
        renderCell: ({ row }) => (
          <Button
            variant="secondary"
            size="sm"
            icon={<RotateCcw />}
            aria-label={`Restaurar a ${row.fullName ?? REMOVED_ROLE_LABELS[row.role].toLowerCase()}`}
            loading={restoringId === row.id}
            blockedReason={restoreBlockedReason ?? restoreBlockedMessage(row)}
            onClick={() => onRestore(row)}
          >
            Restaurar
          </Button>
        ),
      },
    ],
    [onRestore, restoreBlockedReason, restoringId],
  );

  return (
    <DataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      loading={loading}
      label="bajas"
      pagination={{ model: pagination, onChange: onPaginationChange, total }}
      empty={
        filtered ? (
          <EmptyState
            illustration="search"
            title="Sin resultados"
            description="Nadie dado de baja coincide con la búsqueda."
          />
        ) : (
          <EmptyState title="No hay bajas" description="Nadie del personal está dado de baja." />
        )
      }
    />
  );
};
