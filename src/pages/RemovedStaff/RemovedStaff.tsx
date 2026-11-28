import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { GridPaginationModel } from '@mui/x-data-grid';
import { ArrowLeft } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageContainer,
  PageHeader,
  Select,
  TableToolbar,
  type FilterChip,
} from '../../common/components/ui';
import { useDebounce, usePermiso, usePermissions, useUrlParams } from '../../hooks';
import { toApiError } from '../../services/api/errors';
import type { RemovedUser, RemovedUserRole } from '../../services/api/users';
import { useRemovedUsers, useRestoreUser } from '../../services/queries/users';
import { confirm, notify } from '../../utils/notifications';
import { RemovedStaffTable } from './components/RemovedStaffTable';
import { REMOVED_ROLE_LABELS, REMOVED_ROLE_PERMISOS, restoreConfirmation, restoreError } from './staffRemoval';

const PAGE_SIZE = 10;
const ROLES: RemovedUserRole[] = ['delivery', 'admin'];
const ROLE_FILTER_LABELS: Record<RemovedUserRole, string> = { delivery: 'Choferes', admin: 'Administradores' };

/**
 * Las bajas de choferes y administradores de la empresa, con «Restaurar» (`GET /v3/users/removed` y
 * `POST /v3/users/:id/restore`). Cada sesión ve sólo los roles que su permiso le deja ver.
 */
export const RemovedStaff = () => {
  const navigate = useNavigate();
  const { needsDistributor, operateHint } = usePermissions();
  const deliveryPermiso = usePermiso(REMOVED_ROLE_PERMISOS.delivery.code);
  const adminPermiso = usePermiso(REMOVED_ROLE_PERMISOS.admin.code);
  const permisos = { delivery: deliveryPermiso, admin: adminPermiso };
  const visibleRoles = ROLES.filter((role) => permisos[role].allowed);
  const permisosKnown = deliveryPermiso.known && adminPermiso.known;
  const noPermission = permisosKnown && visibleRoles.length === 0;

  const [{ q: search, role: roleParam, page: pageParam }, setFilters] = useUrlParams({ q: '', role: '', page: '1' });
  const debouncedSearch = useDebounce(search.trim());
  const pagination: GridPaginationModel = { page: Math.max(0, Number(pageParam) - 1 || 0), pageSize: PAGE_SIZE };
  const setPagination = (model: GridPaginationModel) => setFilters({ page: String(model.page + 1) });

  // Con un solo rol visible no hay filtro: se pide ese rol. Con los dos, `?role=` elige uno o ninguno (todos).
  const onlyRole = visibleRoles.length === 1 ? visibleRoles[0] : undefined;
  const chosenRole = visibleRoles.find((role) => role === roleParam);
  const role = onlyRole ?? chosenRole;

  const enabled = !needsDistributor && permisosKnown && !noPermission;
  const server = useRemovedUsers(
    { page: pagination.page + 1, limit: PAGE_SIZE, search: debouncedSearch || undefined, role },
    { enabled },
  );
  const rows = server.data?.items ?? [];
  const total = server.data?.total ?? 0;
  const loading = server.isFetching;
  const restore = useRestoreUser();
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // Una `?page=` fuera de rango (o una página que quedó vacía tras restaurar) vuelve a la primera.
  useEffect(() => {
    if (!loading && total > 0 && rows.length === 0 && pagination.page > 0) setFilters({ page: '1' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, total, rows.length, pagination.page]);

  const chips: FilterChip[] = [];
  if (chosenRole && !onlyRole) chips.push({ key: 'role', label: ROLE_FILTER_LABELS[chosenRole] });
  if (search.trim()) chips.push({ key: 'q', label: `"${search.trim()}"` });

  const handleRestore = async (user: RemovedUser) => {
    // Una restauración a la vez: mientras se confirma o se espera la respuesta no sale otro pedido.
    if (restoringId) return;
    setRestoringId(user.id);
    const confirmed = await confirm(restoreConfirmation(user));
    if (!confirmed) {
      setRestoringId(null);
      return;
    }
    const name = user.fullName ?? REMOVED_ROLE_LABELS[user.role].toLowerCase();
    restore.mutate(user.id, {
      onSuccess: () => notify.success(`${name} volvió: su cuenta quedó restaurada`),
      onError: (error) => notify.error(restoreError(error)),
      onSettled: () => setRestoringId(null),
    });
  };

  const forbidden = noPermission || (server.error !== null && toApiError(server.error).status === 403);
  const missing = (onlyRole ? [onlyRole] : ROLES).map((r) => `«${REMOVED_ROLE_PERMISOS[r].label}»`).join(' o ');

  let body;
  if (needsDistributor) {
    body = <EmptyState title="Elegí una distribuidora" description={operateHint} />;
  } else if (forbidden) {
    body = (
      <EmptyState
        title="No tenés permiso para ver las bajas"
        description={`Hace falta el permiso ${missing} en tu rol del personal.`}
      />
    );
  } else if (server.error) {
    body = <ErrorState error={server.error} resource="Las bajas" onRetry={() => void server.refetch()} />;
  } else {
    body = (
      <RemovedStaffTable
        rows={rows}
        total={total}
        loading={loading || !enabled}
        filtered={chips.length > 0}
        pagination={pagination}
        onPaginationChange={setPagination}
        onRestore={(user) => void handleRestore(user)}
        restoringId={restoringId}
        restoreBlockedReason={operateHint}
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title="Personal dado de baja"
        description="Choferes y administradores que dieron de baja. Restaurarlos vuelve su cuenta, su legajo y su vehículo."
        actions={
          <Button variant="secondary" icon={<ArrowLeft />} onClick={() => navigate(-1)}>
            Volver
          </Button>
        }
      />
      <Card>
        {!needsDistributor && !forbidden && (
          <TableToolbar
            search={{
              label: 'Buscar personal dado de baja',
              placeholder: 'Nombre, correo o teléfono',
              value: search,
              onChange: (value) => setFilters({ q: value, page: '1' }),
            }}
            filters={
              visibleRoles.length > 1 ? (
                <Select
                  label="Rol"
                  value={chosenRole ?? ''}
                  onChange={(e) => setFilters({ role: e.target.value, page: '1' })}
                  options={[
                    { value: '', label: 'Todos' },
                    ...visibleRoles.map((r) => ({ value: r, label: ROLE_FILTER_LABELS[r] })),
                  ]}
                />
              ) : undefined
            }
            chips={chips}
            onRemoveChip={(key) => setFilters({ [key]: '', page: '1' })}
            onClearChips={() => setFilters({ q: '', role: '', page: '1' })}
            resultCount={server.data ? total : undefined}
            noun={['baja', 'bajas']}
          />
        )}
        {body}
      </Card>
    </PageContainer>
  );
};
