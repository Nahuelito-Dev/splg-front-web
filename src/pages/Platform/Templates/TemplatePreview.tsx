import { EmptyState, ErrorState, Skeleton } from '../../../common/components/ui';
import type {
  PlatformTemplatePreview,
  TemplatePreviewProcess,
  TemplatePreviewProduct,
  TemplatePreviewZone,
} from '../../../services/api/types';
import { usePlatformTemplatePreview } from '../../../services/queries/onboarding';
import { formatCurrencyExact } from '../../../utils/format';
import { MAP_HEIGHT, MAP_WIDTH, zoneShapes } from './templateRules';

const ProductsPreview = ({ products }: { products: TemplatePreviewProduct[] }) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-[280px] border-collapse text-sm">
      <caption className="sr-only">Productos que se crean</caption>
      <thead>
        <tr className="border-b border-outline text-left text-xs font-medium text-muted">
          <th scope="col" className="py-2 pr-3">
            Producto
          </th>
          <th scope="col" className="px-3 py-2 text-right">
            Precio
          </th>
          <th scope="col" className="py-2 pl-3 text-right">
            Envase
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-outline">
        {products.map((product) => (
          <tr key={product.type}>
            <th scope="row" className="py-2 pr-3 text-left font-normal text-ink">
              {product.type}
              <span className="block text-xs text-muted">
                {product.weight.toLocaleString('es-AR')} kg{product.description ? ` · ${product.description}` : ''}
              </span>
            </th>
            <td className="px-3 py-2 text-right tabular-nums text-ink">{formatCurrencyExact(product.price)}</td>
            <td className="py-2 pl-3 text-right tabular-nums text-ink-2">
              {product.containerPrice === null ? '—' : formatCurrencyExact(product.containerPrice)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const ZonesPreview = ({ zones }: { zones: TemplatePreviewZone[] }) => (
  <div className="grid gap-4 sm:grid-cols-[minmax(0,320px)_1fr]">
    <svg
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="img"
      aria-label={`Forma de ${zones.length === 1 ? 'la zona' : `las ${zones.length} zonas`}, a escala`}
      className="h-auto w-full rounded-lg border border-outline bg-surface-muted text-primary"
    >
      {zoneShapes(zones).map((shape) => (
        <polygon
          key={shape.name}
          points={shape.points}
          fill="currentColor"
          fillOpacity={0.18}
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinejoin="round"
          style={shape.color ? { color: shape.color } : undefined}
        />
      ))}
    </svg>
    <ul className="space-y-2 text-sm">
      {zones.map((zone) => (
        <li key={zone.name} className="flex items-start gap-2">
          <span
            aria-hidden="true"
            className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary"
            style={zone.color ? { background: zone.color } : undefined}
          />
          <span className="min-w-0">
            <span className="block break-words text-ink">{zone.name}</span>
            <span className="block text-xs text-muted">
              {zone.label ? `${zone.label} · ` : ''}
              {zone.polygon.length} vértices · sin recargo
            </span>
          </span>
        </li>
      ))}
    </ul>
  </div>
);

const ProcessesPreview = ({ processes }: { processes: TemplatePreviewProcess[] }) => (
  <ul className="space-y-3 text-sm">
    {processes.map((process) => (
      <li key={process.process}>
        <p className="font-medium text-ink">{process.title}</p>
        <ul className="mt-1 space-y-1">
          {process.params.map((param) => (
            <li key={param.key} className="flex flex-wrap items-baseline justify-between gap-x-3 text-ink-2">
              <span className="min-w-0 break-words">{param.description}</span>
              <span className="tabular-nums text-ink">
                {param.value.toLocaleString('es-AR')}
                {param.unit ? ` ${param.unit}` : ''}
                <span className="ml-1 text-xs text-muted">(por omisión, {param.default.toLocaleString('es-AR')})</span>
              </span>
            </li>
          ))}
        </ul>
      </li>
    ))}
  </ul>
);

export const TemplatePreviewBody = ({ preview }: { preview: PlatformTemplatePreview }) => {
  if (preview.kind === 'catalog') return <ProductsPreview products={preview.products} />;
  if (preview.kind === 'coverage_zones') return <ZonesPreview zones={preview.zones} />;
  return <ProcessesPreview processes={preview.processes} />;
};

interface Props {
  templateId: string | null;
  /** Qué se ve cuando no hay plantilla elegida. */
  emptyText?: string;
}

/** Lo que el alta crearía con la plantilla (`GET /v3/platform/templates/:id/preview`), con sus estados. */
export const TemplatePreview = ({ templateId, emptyText = 'Elegí una plantilla para ver lo que se crea.' }: Props) => {
  const query = usePlatformTemplatePreview(templateId);
  if (!templateId) return <p className="text-sm text-muted">{emptyText}</p>;
  if (query.error) {
    return <ErrorState error={query.error} resource="La plantilla" onRetry={() => void query.refetch()} />;
  }
  if (query.isPending) {
    return (
      <div role="status" aria-label="Cargando la vista previa" className="space-y-2">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-2/3" />
      </div>
    );
  }
  const { data } = query;
  if (data.products.length + data.zones.length + data.processes.length === 0) {
    return <EmptyState compact title="La plantilla no tiene contenido" />;
  }
  return (
    <section aria-label={`Vista previa de ${data.name}`} className="space-y-2">
      <p className="text-xs text-muted">
        «{data.name}», versión {data.version}
      </p>
      <TemplatePreviewBody preview={data} />
    </section>
  );
};
