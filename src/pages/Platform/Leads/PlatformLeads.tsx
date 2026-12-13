import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Button,
  Card,
  ExportCsvButton,
  PageContainer,
  PageHeader,
  Select,
  StatusFilterTabs,
  TableToolbar,
  type FilterChip,
} from '../../../common/components/ui';
import { useUrlPagedParams, useUrlParams } from '../../../hooks';
import type { LeadSource } from '../../../services/api/leads';
import { useLeadAssignees, useLeads } from '../../../services/queries/leads';
import { CreateLeadModal } from './components/CreateLeadModal';
import { LeadDetailDrawer } from './components/LeadDetailDrawer';
import { LeadsTable } from './components/LeadsTable';
import { SOURCE_LABEL, STATUSES, STATUS_LABEL } from './leadRules';

const PAGE_SIZE = 20;
const SOURCES = Object.keys(SOURCE_LABEL) as LeadSource[];
const sourceOptions = [
  { value: '', label: 'Todos los orígenes' },
  ...Object.entries(SOURCE_LABEL).map(([value, label]) => ({ value, label })),
];
const ownAssigneeOptions = [
  { value: '', label: 'Todos' },
  { value: 'me', label: 'Asignados a mí' },
  { value: 'none', label: 'Sin asignar' },
];

export const PlatformLeads = () => {
  const [filters, setFilters, pagination, setPagination] = useUrlPagedParams(
    { status: '', source: '', assignedTo: '', q: '' },
    PAGE_SIZE,
  );
  const [{ lead }, setSelection] = useUrlParams({ lead: '' });
  const [creating, setCreating] = useState(false);
  // La dirección la puede escribir cualquiera: un estado u origen que no existe es como no filtrar.
  const status = STATUSES.find((value) => value === filters.status);
  const source = SOURCES.find((value) => value === filters.source);
  const queryFilters = useMemo(
    () => ({
      status: status && [status],
      source: source && [source],
      assignedTo: filters.assignedTo || undefined,
      q: filters.q || undefined,
      limit: pagination.pageSize,
      offset: pagination.page * pagination.pageSize,
    }),
    [status, source, filters, pagination],
  );
  const { data, error, isPending, isFetching, refetch } = useLeads(queryFilters);
  const team = useLeadAssignees().data ?? [];
  const assigneeOptions = [
    ...ownAssigneeOptions,
    ...team.map((person) => ({ value: person.userId, label: person.fullName })),
  ];
  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  // `total` ya viene con el estado elegido: «Todos» es la suma de las pestañas.
  const byStatus = data?.counts;
  const all = byStatus ? Object.values(byStatus).reduce((sum, count) => sum + count, 0) : null;
  const counts = { all, ...byStatus };
  const chips: FilterChip[] = [
    ...(status ? [{ key: 'status', label: STATUS_LABEL[status] }] : []),
    ...(source ? [{ key: 'source', label: SOURCE_LABEL[source] }] : []),
    ...(filters.assignedTo
      ? [
          {
            key: 'assignedTo',
            // Un id que no está en la lista (todavía cargando, o quien ya no está en el equipo) no se muestra crudo.
            label: assigneeOptions.find((option) => option.value === filters.assignedTo)?.label ?? 'Responsable',
          },
        ]
      : []),
    ...(filters.q.trim() ? [{ key: 'q', label: `“${filters.q.trim()}”` }] : []),
  ];
  const clearFilter = (key: string) => setFilters({ [key]: '' } as Partial<typeof filters>);

  return (
    <PageContainer>
      <PageHeader
        title="Leads"
        description="Consultas de empresas interesadas en SPLG y su seguimiento comercial."
        actions={
          <div className="flex flex-wrap gap-2">
            <ExportCsvButton
              filename="leads"
              headers={['Contacto', 'Empresa', 'Origen', 'Estado', 'Responsable', 'Actividad']}
              rows={rows.map((item) => [
                item.contactName,
                item.companyName ?? '',
                SOURCE_LABEL[item.source],
                STATUS_LABEL[item.status],
                item.assignedTo?.name ?? '',
                item.lastActivityAt,
              ])}
            />
            <Button icon={<Plus />} onClick={() => setCreating(true)}>
              Nuevo lead
            </Button>
          </div>
        }
      />
      <Card>
        <StatusFilterTabs
          options={STATUSES.map((value) => ({ value, label: STATUS_LABEL[value] }))}
          value={status ?? ''}
          onChange={(status) => setFilters({ status })}
          counts={counts}
          label="Filtrar leads por estado"
          idPrefix="lead-status"
        >
          <TableToolbar
            search={{
              label: 'Buscar leads',
              placeholder: 'Contacto, empresa, correo o teléfono',
              value: filters.q,
              onChange: (q) => setFilters({ q }),
            }}
            filters={
              <>
                <Select
                  label="Origen"
                  options={sourceOptions}
                  value={source ?? ''}
                  onChange={(event) => setFilters({ source: event.target.value })}
                />
                <Select
                  label="Responsable"
                  options={assigneeOptions}
                  value={filters.assignedTo}
                  onChange={(event) => setFilters({ assignedTo: event.target.value })}
                />
              </>
            }
            chips={chips}
            onRemoveChip={clearFilter}
            onClearChips={() => setFilters({ status: '', source: '', assignedTo: '', q: '' })}
            resultCount={total}
            noun={['lead', 'leads']}
          />
          <LeadsTable
            rows={rows}
            total={total}
            loading={isPending || isFetching}
            error={error}
            onRetry={() => void refetch()}
            pagination={{ model: pagination, onChange: setPagination }}
            onOpen={(item) => setSelection({ lead: item.leadId })}
          />
        </StatusFilterTabs>
      </Card>
      <LeadDetailDrawer open={Boolean(lead)} leadId={lead || null} onClose={() => setSelection({ lead: '' })} />
      <CreateLeadModal open={creating} onClose={() => setCreating(false)} />
    </PageContainer>
  );
};

export default PlatformLeads;
