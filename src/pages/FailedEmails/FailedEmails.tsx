import {
  Card,
  DateRangeFilter,
  EmptyState,
  ErrorState,
  ListSkeleton,
  PageContainer,
  PageHeader,
  Select,
  TableToolbar,
  type FilterChip,
} from '../../common/components/ui';
import { useDebounce, usePermissions } from '../../hooks';
import { useMinuteClock } from '../../hooks/useMinuteClock';
import { useClampPage, useUrlPagedParams } from '../../hooks/useUrlParam';
import type { EmailOutboxStatus } from '../../services/api/emailOutbox';
import { useEmailOutbox } from '../../services/queries/emailOutbox';
import { formatDay } from '../../utils/format';
import { EMAIL_TYPE_OPTIONS } from './emailOutboxRules';
import { FailedEmailDrawer } from './components/FailedEmailDrawer';
import { FailedEmailsTable } from './components/FailedEmailsTable';

const PAGE_SIZE = 10;

const STATUSES: EmailOutboxStatus[] = ['failed', 'pending', 'discarded', 'sent'];
const STATUS_OPTIONS = [
  { value: 'failed', label: 'Fallidos' },
  { value: 'pending', label: 'Pendientes (en cola o reintentando)' },
  { value: 'discarded', label: 'Descartados' },
  { value: 'sent', label: 'Enviados' },
  { value: 'all', label: 'Todos los estados' },
];
const TYPE_OPTIONS = [{ value: 'all', label: 'Todos los tipos' }, ...EMAIL_TYPE_OPTIONS];

/**
 * Correos con problemas: la cola de correos del sistema (`/v3/email-outbox`) con los que fallaron, los que se están
 * reintentando y los descartados. Cada uno se abre en un detalle con sus intentos, y se puede reenviar o descartar con
 * el permiso `avisos.reenviar`. Los destinatarios se ven enmascarados.
 */
export const FailedEmails = () => {
  const { needsDistributor } = usePermissions();
  const now = useMinuteClock();
  const [{ status: statusParam, type, from, to, q, id }, setFilters, pagination, setPagination] = useUrlPagedParams(
    { status: 'failed', type: 'all', from: '', to: '', q: '', id: '' },
    PAGE_SIZE,
  );
  const status = STATUSES.find((s) => s === statusParam);
  const typeFilter = type !== 'all' ? type : undefined;
  const term = useDebounce(q.trim());

  const { data, isLoading, isFetching, error, refetch } = useEmailOutbox(
    {
      status,
      type: typeFilter,
      from: from || undefined,
      to: to || undefined,
      term: term || undefined,
      limit: pagination.pageSize,
      offset: pagination.page * pagination.pageSize,
    },
    !needsDistributor,
  );
  const rows = data?.data ?? [];
  const total = data?.total ?? 0;
  // Una página fuera de rango (`?page=999`, o el total bajó) vuelve a la última que existe.
  useClampPage(pagination, data?.total, setPagination);
  // El correo abierto vive en la URL (`?id=<id>`): se puede compartir el enlace al detalle.
  const selected = rows.find((row) => row.id === id) ?? null;

  const chips: FilterChip[] = [];
  if (typeFilter)
    chips.push({
      key: 'type',
      name: 'Tipo',
      label: EMAIL_TYPE_OPTIONS.find((o) => o.value === typeFilter)?.label ?? typeFilter,
    });
  if (from || to)
    chips.push({
      key: 'dates',
      name: 'Fechas',
      label: `${from ? formatDay(from) : '…'} a ${to ? formatDay(to) : '…'}`,
    });
  if (q.trim()) chips.push({ key: 'q', label: `"${q.trim()}"` });
  const removeChip = (key: string) => {
    if (key === 'type') setFilters({ type: 'all' });
    else if (key === 'dates') setFilters({ from: '', to: '' });
    else setFilters({ q: '' });
  };

  return (
    <PageContainer>
      <PageHeader
        title="Correos con problemas"
        description="Los correos del sistema que fallaron, se están reintentando o se descartaron. Podés reenviarlos o descartarlos. Los destinatarios se ven enmascarados."
      />
      {needsDistributor ? (
        <Card className="p-6">
          <EmptyState
            title="Elegí una distribuidora"
            description="Como administrador general, elegí una con «Ver como» para ver sus correos."
          />
        </Card>
      ) : isLoading ? (
        <Card>
          <ListSkeleton />
        </Card>
      ) : error ? (
        <Card>
          <ErrorState error={error} resource="Los correos" onRetry={() => void refetch()} />
        </Card>
      ) : (
        <Card>
          <TableToolbar
            filters={
              <>
                <Select
                  label="Estado"
                  className="sm:w-56"
                  value={status ?? 'all'}
                  options={STATUS_OPTIONS}
                  onChange={(e) => setFilters({ status: e.target.value })}
                />
                <Select
                  label="Tipo"
                  className="sm:w-64"
                  value={typeFilter ?? 'all'}
                  options={TYPE_OPTIONS}
                  onChange={(e) => setFilters({ type: e.target.value })}
                />
                <DateRangeFilter label="Fecha" from={from} to={to} onChange={(range) => setFilters({ ...range })} />
              </>
            }
            search={{
              label: 'Buscar correos',
              placeholder: 'Destinatario o asunto',
              value: q,
              onChange: (value) => setFilters({ q: value }),
            }}
            chips={chips}
            onRemoveChip={removeChip}
            onClearChips={() => setFilters({ type: 'all', from: '', to: '', q: '' })}
            resultCount={total}
            noun={['correo', 'correos']}
          />
          <FailedEmailsTable
            rows={rows}
            total={total}
            loading={isFetching}
            pagination={pagination}
            onPaginationChange={setPagination}
            filtered={chips.length > 0 || status !== 'failed'}
            now={now}
            onView={(item) => setFilters({ id: item.id }, { keepPage: true })}
          />
        </Card>
      )}

      <FailedEmailDrawer item={selected} now={now} onClose={() => setFilters({ id: '' }, { keepPage: true })} />
    </PageContainer>
  );
};
