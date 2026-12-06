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
import type { LeadSource, LeadStatus } from '../../../services/api/leads';
import { useLeadAssignees, useLeads } from '../../../services/queries/leads';
import { CreateLeadModal } from './components/CreateLeadModal';
import { LeadDetailDrawer } from './components/LeadDetailDrawer';
import { LeadsTable } from './components/LeadsTable';
import { SOURCE_LABEL, STATUSES, STATUS_LABEL } from './leadRules';

const PAGE_SIZE = 20;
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
  const queryFilters = useMemo(
    () => ({
      status: filters.status ? [filters.status as LeadStatus] : undefined,
      source: filters.source ? [filters.source as LeadSource] : undefined,
      assignedTo: filters.assignedTo || undefined,
      q: filters.q || undefined,
      limit: pagination.pageSize,
      offset: pagination.page * pagination.pageSize,
    }),
    [filters, pagination],
  );
  const { data, error, isPending, isFetching, refetch } = useLeads(queryFilters);
  const team = useLeadAssignees().data ?? [];
  const assigneeOptions = [
    ...ownAssigneeOptions,
    ...team.map((person) => ({ value: person.userId, label: person.fullName })),
  ];
  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  const counts = { all: total, ...(data?.counts ?? {}) };
  const chips: FilterChip[] = [
    ...(filters.status ? [{ key: 'status', label: STATUS_LABEL[filters.status as LeadStatus] }] : []),
    ...(filters.source ? [{ key: 'source', label: SOURCE_LABEL[filters.source as LeadSource] }] : []),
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
          value={filters.status}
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
                  value={filters.source}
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
