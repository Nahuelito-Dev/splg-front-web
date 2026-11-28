import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { GridPaginationModel } from '@mui/x-data-grid';
import PersonAddAlt1Icon from '@mui/icons-material/PersonAddAlt1';
import { ArchiveRestore, SearchCheck, ShieldCheck, ShieldX } from 'lucide-react';
import {
  AnalyticSummary,
  Button,
  Card,
  PageHeader,
  SelectionBar,
  tabPanelProps,
  type AnalyticItem,
  type FilterChip,
  PageContainer,
  TableToolbar,
} from '../../common/components/ui';
import { missingPermisoHint, useDebounce, usePermiso, usePermissions, useUrlParams } from '../../hooks';
import { deliveryQuery } from '../../services/api/deliveries';
import type { Delivery } from '../../services/api/types';
import {
  useBulkValidateDeliveries,
  useDeleteDelivery,
  useDeliveries,
  useDeliveryStatusCounts,
  useInvalidateDelivery,
  useValidateDelivery,
  type DeliveriesStatusTab,
} from '../../services/queries/deliveries';
import type { BatchResult } from '../../utils/batch';
import { driverStatus } from '../../utils/statusLabels';
import { confirm, notify } from '../../utils/notifications';
import { DeliveriesTable } from './components/DeliveriesTable';
import { DELIVERY_TABS_ID, DeliveryStatusTabs } from './components/DeliveryStatusTabs';
import { DELIVERY_TAB_LABELS, isDeliveriesStatusTab } from './deliveryTabs';
import { FindDeliveryByUserModal } from './components/FindDeliveryByUserModal';
import { asText } from '../../utils/csv';

export const Deliveries = () => {
  // Editar, dar de baja y validar piden la distribuidora (X-Distributor): sin «Ver como» la API contesta 400.
  const { canOperate, canWrite, writeHint, needsDistributor, operateHint } = usePermissions();
  // El alta pide `personal.gestionar` en la API.
  const manageStaff = usePermiso('personal.gestionar');
  const createHint = (canWrite ? undefined : writeHint) ?? missingPermisoHint(manageStaff, 'Gestionar el personal');
  // El grupo y la búsqueda viven en la URL: al volver de una ficha o recargar, la lista queda como estaba.
  const [{ status: statusParam, q: search, page: pageParam }, setFilters] = useUrlParams({
    status: 'all',
    q: '',
    page: '1',
  });
  const statusTab: DeliveriesStatusTab = isDeliveriesStatusTab(statusParam) ? statusParam : 'all';
  const debouncedSearch = useDebounce(search.trim());
  const pagination: GridPaginationModel = { page: Math.max(0, Number(pageParam) - 1 || 0), pageSize: 10 };
  const setPagination = (model: GridPaginationModel) => setFilters({ page: String(model.page + 1) });
  const navigate = useNavigate();
  const location = useLocation();
  const openForm = (path: string) => navigate(path, { state: { from: `${location.pathname}${location.search}` } });
  const [findingByUser, setFindingByUser] = useState(false);

  const { data, isFetching } = useDeliveries(pagination, debouncedSearch, statusTab);
  const counts = useDeliveryStatusCounts(debouncedSearch);
  // Una `?page=` fuera de rango vuelve a la primera.
  useEffect(() => {
    if (data && !isFetching && data.total > 0 && data.rows.length === 0 && pagination.page > 0)
      setFilters({ page: '1' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, isFetching, pagination.page]);
  const deleteDelivery = useDeleteDelivery();
  const validateDelivery = useValidateDelivery();
  const invalidateDelivery = useInvalidateDelivery();
  const bulkValidate = useBulkValidateDeliveries();

  // La selección es sólo de lo que se ve: cambiar de grupo, búsqueda o página la suelta.
  const [selected, setSelected] = useState<Record<string, Delivery>>({});
  const clearSelection = () => setSelected({});
  const visible = data?.rows ?? [];
  const visibleIds = new Set(visible.map((delivery) => delivery.delivery_id));
  const selectedDeliveries = Object.values(selected).filter((delivery) => visibleIds.has(delivery.delivery_id));
  const handleSelection = (ids: string[]) =>
    setSelected((previous) => {
      const known = { ...previous, ...Object.fromEntries(visible.map((delivery) => [delivery.delivery_id, delivery])) };
      return Object.fromEntries(ids.flatMap((id) => (known[id] ? [[id, known[id]]] : [])));
    });
  /** Deja marcados sólo los que fallaron o no se llegaron a procesar, para reintentar sin volver a buscarlos. */
  const keepPending = (result: BatchResult) =>
    setSelected((previous) =>
      Object.fromEntries(
        [...result.failed.map((f) => f.id), ...result.notRun].flatMap((id) =>
          previous[id] ? [[id, previous[id]]] : [],
        ),
      ),
    );
  const startBulk = async (validated: boolean) => {
    const targets = selectedDeliveries.filter((delivery) => delivery.validated !== validated);
    if (targets.length === 0) {
      notify.error(
        new Error(validated ? 'Los choferes marcados ya están validados' : 'Ningún chofer marcado está validado'),
      );
      return;
    }
    const confirmed = await confirm({
      title: validated ? '¿Validar los choferes marcados?' : '¿Retirar la validación de los choferes marcados?',
      text: `${targets.length} ${targets.length === 1 ? 'chofer' : 'choferes'}. ${
        validated ? 'Van a poder recibir pedidos.' : 'Dejan de recibir pedidos hasta que se los vuelva a validar.'
      }`,
      confirmText: validated ? 'Validar' : 'Retirar validación',
      danger: !validated,
    });
    if (!confirmed) return;
    bulkValidate.mutate(
      { ids: targets.map((delivery) => delivery.delivery_id), validated },
      { onSuccess: keepPending },
    );
  };

  const summary: AnalyticItem[] = (['unvalidated', 'enabled', 'disabled'] as const).map((tab) => ({
    key: tab,
    label: DELIVERY_TAB_LABELS[tab],
    count: counts[tab],
    tone: tab === 'enabled' ? 'success' : tab === 'disabled' ? 'danger' : 'warn',
  }));
  const exportRows = selectedDeliveries.map((delivery) => [
    delivery.user?.full_name ?? '',
    delivery.user?.email ?? '',
    asText(delivery.user?.phone_number),
    delivery.calification ?? '',
    driverStatus(delivery).text,
  ]);

  const handleSearch = (value: string) => {
    clearSelection();
    setFilters({ q: value, page: '1' });
  };

  const handleStatusTab = (value: DeliveriesStatusTab) => {
    clearSelection();
    setFilters({ status: value, page: '1' });
  };

  const chips: FilterChip[] = [];
  if (statusTab !== 'all') chips.push({ key: 'status', label: DELIVERY_TAB_LABELS[statusTab] });
  if (search.trim()) chips.push({ key: 'q', label: `"${search.trim()}"` });
  const removeChip = (key: string) => (key === 'status' ? handleStatusTab('all') : handleSearch(''));

  const handleDelete = async (delivery: Delivery) => {
    const confirmed = await confirm({
      title: '¿Dar de baja al chofer?',
      text: `${delivery.user?.full_name ?? 'El chofer'} no va a poder volver a entrar. Su historial se conserva.`,
      confirmText: 'Dar de baja',
      danger: true,
    });
    if (!confirmed) return;
    deleteDelivery.mutate(delivery.delivery_id, {
      onSuccess: () => notify.success('Chofer dado de baja'),
      onError: notify.error,
    });
  };

  const handleToggleValidated = (delivery: Delivery) => {
    const mutation = delivery.validated ? invalidateDelivery : validateDelivery;
    mutation.mutate(delivery.delivery_id, {
      onSuccess: () => notify.success(delivery.validated ? 'Validación retirada' : 'Chofer validado'),
      onError: notify.error,
    });
  };

  return (
    <PageContainer>
      <PageHeader
        title="Choferes"
        description="La flota de repartidores de la distribuidora."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<SearchCheck />} onClick={() => setFindingByUser(true)}>
              Buscar por usuario
            </Button>
            <Button
              variant="secondary"
              icon={<ArchiveRestore />}
              onClick={() => navigate('/staff/removed?role=delivery')}
              blockedReason={
                (needsDistributor ? operateHint : undefined) ?? missingPermisoHint(manageStaff, 'Gestionar el personal')
              }
            >
              Dados de baja
            </Button>
            <Button icon={<PersonAddAlt1Icon />} onClick={() => openForm('/deliveries/new')} blockedReason={createHint}>
              Nuevo chofer
            </Button>
          </div>
        }
      />

      <AnalyticSummary
        label="Choferes por estado"
        items={summary}
        selected={statusTab === 'all' || statusTab === 'online' ? undefined : statusTab}
        onSelect={(key) => handleStatusTab(key === statusTab ? 'all' : (key as DeliveriesStatusTab))}
      />

      <Card>
        <DeliveryStatusTabs value={statusTab} onChange={handleStatusTab} counts={counts} />
        <div {...tabPanelProps(DELIVERY_TABS_ID, statusTab)}>
          <TableToolbar
            search={{
              label: 'Buscar choferes',
              placeholder: 'Nombre, email, teléfono o patente',
              value: search,
              onChange: (value) => handleSearch(value),
            }}
            serverExport={{
              resource: 'choferes',
              params: deliveryQuery(debouncedSearch, statusTab === 'all' ? undefined : statusTab),
              // «En línea» lista los habilitados, validados y disponibles (`/delivery/active`); el exporte sólo filtra
              // por disponibles y traería choferes que la pestaña no muestra.
              blockedReason:
                statusTab === 'online' ? 'Para exportar los choferes en línea, exportá desde «Todos»' : undefined,
            }}
            csv={
              selectedDeliveries.length > 0
                ? {
                    filename: 'choferes',
                    label: 'Exportar selección',
                    headers: ['Chofer', 'Email', 'Teléfono', 'Calificación', 'Estado'],
                    rows: exportRows,
                  }
                : undefined
            }
            chips={chips}
            onRemoveChip={removeChip}
            onClearChips={() => {
              clearSelection();
              setFilters({ status: 'all', q: '', page: '1' });
            }}
            resultCount={data?.total}
            noun={['chofer', 'choferes']}
          />
          {canOperate && (
            <SelectionBar
              count={selectedDeliveries.length}
              noun={['chofer', 'choferes']}
              onClear={clearSelection}
              busy={bulkValidate.isPending}
              onStop={bulkValidate.stop}
            >
              <Button
                size="sm"
                variant="secondary"
                icon={<ShieldCheck />}
                disabled={bulkValidate.isPending}
                onClick={() => void startBulk(true)}
              >
                Validar
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<ShieldX />}
                disabled={bulkValidate.isPending}
                onClick={() => void startBulk(false)}
              >
                Retirar validación
              </Button>
            </SelectionBar>
          )}
          <DeliveriesTable
            rows={data?.rows ?? []}
            total={data?.total ?? 0}
            loading={isFetching}
            pagination={pagination}
            onPaginationChange={setPagination}
            onEdit={canOperate ? (delivery) => openForm(`/deliveries/${delivery.delivery_id}/edit`) : undefined}
            onDelete={canOperate ? (delivery) => void handleDelete(delivery) : undefined}
            onToggleValidated={canOperate ? handleToggleValidated : undefined}
            filtered={chips.length > 0}
            selection={canOperate ? { ids: Object.keys(selected), onChange: handleSelection } : undefined}
            onPageChange={clearSelection}
          />
        </div>
      </Card>

      <FindDeliveryByUserModal open={findingByUser} onClose={() => setFindingByUser(false)} />
    </PageContainer>
  );
};
