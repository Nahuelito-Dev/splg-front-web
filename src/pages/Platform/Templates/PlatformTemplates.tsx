import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Modal,
  PageContainer,
  PageHeader,
  RowActions,
  Select,
  Skeleton,
} from '../../../common/components/ui';
import type { TemplateKind } from '../../../services/api/onboarding';
import { errorMessage } from '../../../services/api/errors';
import type { PlatformTemplate } from '../../../services/api/types';
import { useDeletePlatformTemplate, usePlatformTemplates } from '../../../services/queries/onboarding';
import { formatDateTime } from '../../../utils/format';
import { confirm, notify } from '../../../utils/notifications';
import { TemplateFormModal } from './TemplateFormModal';
import { TemplatePreview } from './TemplatePreview';
import { activeLabel, itemCountLabel, KIND_LABEL, TEMPLATE_KINDS } from './templateRules';

const PAGE_SIZE = 20;
const ALL = '';

type FormState = { open: false } | { open: true; template: PlatformTemplate | null };

/**
 * «Plantillas» de la plataforma: los catálogos, zonas y parámetros que el alta guiada copia a una empresa nueva.
 * Editarlas o darlas de baja no cambia a ninguna empresa: lo copiado es de cada una.
 */
export const PlatformTemplates = () => {
  const [kind, setKind] = useState<TemplateKind | typeof ALL>(ALL);
  const [page, setPage] = useState(0);
  const [form, setForm] = useState<FormState>({ open: false });
  const [previewed, setPreviewed] = useState<PlatformTemplate | null>(null);
  const query = usePlatformTemplates({
    kind: kind || undefined,
    includeInactive: true,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  });
  const remove = useDeletePlatformTemplate();
  const templates = query.data?.data ?? [];
  const total = query.data?.total ?? 0;
  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);

  const onDelete = async (template: PlatformTemplate) => {
    const confirmed = await confirm({
      title: `¿Dar de baja «${template.name}»?`,
      text: 'Deja de ofrecerse en el alta guiada. Las empresas que se dieron de alta con ella no cambian: su catálogo, sus zonas y sus parámetros son de cada una.',
      confirmText: 'Dar de baja',
      danger: true,
    });
    if (!confirmed) return;
    remove.mutate(template.templateId, {
      onSuccess: () => notify.success(`Plantilla «${template.name}» dada de baja`),
      onError: (error) => notify.error(errorMessage(error)),
    });
  };

  return (
    <PageContainer>
      <PageHeader
        title="Plantillas"
        description="Lo que el alta guiada copia a una empresa nueva: productos con su precio sugerido, zonas de cobertura y parámetros de procesos. Lo copiado es de la empresa: cambiar una plantilla no cambia a ninguna."
        actions={
          <Button
            icon={<Plus aria-hidden="true" className="h-4 w-4" />}
            onClick={() => setForm({ open: true, template: null })}
          >
            Nueva plantilla
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-outline p-4">
          <div className="w-full sm:w-64">
            <Select
              label="Tipo"
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as TemplateKind | typeof ALL);
                setPage(0);
              }}
              options={[
                { value: ALL, label: 'Todos' },
                ...TEMPLATE_KINDS.map((value) => ({ value, label: KIND_LABEL[value] })),
              ]}
            />
          </div>
          <Link
            to="/platform/onboarding"
            className="text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            Ir al alta guiada
          </Link>
        </div>
        {query.error ? (
          <ErrorState error={query.error} resource="Las plantillas" onRetry={() => void query.refetch()} />
        ) : query.isPending ? (
          <div role="status" aria-label="Cargando las plantillas" className="space-y-3 p-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : templates.length === 0 ? (
          <EmptyState
            title={kind ? 'No hay plantillas de ese tipo' : 'Todavía no hay plantillas'}
            description="Con una plantilla de catálogo y otra de zonas, una empresa nueva arranca con productos y cobertura cargados."
            action={<Button onClick={() => setForm({ open: true, template: null })}>Nueva plantilla</Button>}
          />
        ) : (
          <>
            <ul aria-label="Plantillas" className="divide-y divide-outline">
              {templates.map((template) => (
                <li key={template.templateId} className="flex items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="break-words font-medium text-ink">{template.name}</span>
                      <Badge label={activeLabel(template)} />
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {KIND_LABEL[template.kind]} · {itemCountLabel(template.kind, template.itemCount)}
                      {template.region ? ` · ${template.region}` : ''} · versión {template.version} · actualizada el{' '}
                      {formatDateTime(template.updatedAt)}
                    </p>
                  </div>
                  <RowActions
                    rowLabel={template.name}
                    onView={() => setPreviewed(template)}
                    onEdit={() => setForm({ open: true, template })}
                    onDelete={() => void onDelete(template)}
                    deleteLabel="Dar de baja"
                  />
                </li>
              ))}
            </ul>
            {total > PAGE_SIZE && (
              <div className="flex items-center justify-between gap-2 border-t border-outline p-3 text-sm text-muted">
                <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  Anterior
                </Button>
                <span>
                  Página {page + 1} de {lastPage + 1}
                </span>
                <Button size="sm" variant="secondary" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
                  Siguiente
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
      <TemplateFormModal
        open={form.open}
        template={form.open ? form.template : null}
        onClose={() => setForm({ open: false })}
      />
      <Modal
        open={previewed !== null}
        onClose={() => setPreviewed(null)}
        size="md"
        title={previewed ? `Vista previa: ${previewed.name}` : 'Vista previa'}
        description="Lo que el alta crearía en la empresa nueva."
        footer={
          <Button variant="secondary" onClick={() => setPreviewed(null)}>
            Cerrar
          </Button>
        }
      >
        <TemplatePreview templateId={previewed?.templateId ?? null} />
      </Modal>
    </PageContainer>
  );
};
