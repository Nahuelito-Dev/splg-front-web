import type { ModuleKey } from '../../services/api/modules';
import type { ModuleStatus } from '../../services/api/types';
import { errorMessage } from '../../services/api/errors';
import { useCompanyContext } from '../../services/queries/companyContext';
import { useCompanyModules } from '../../services/queries/modules';
import { formatDateTime } from '../../utils/format';
import { MODULE_STATE, labelOf } from '../../utils/statusLabels';
import { Badge, Button, Skeleton } from './ui';

/** Lo que acompaña al estado, en palabras de la empresa: nunca un error técnico ni un identificador. */
const moduleStatusDetail = (status: ModuleStatus): string[] => {
  if (status.state === 'paused') {
    return [status.message ?? 'Lo estamos revisando. Vuelve a funcionar solo cuando terminemos.'];
  }
  if (status.state === 'off') return ['Lo apagaste en la configuración: no hace nada hasta que lo enciendas.'];
  if (status.state === 'not_in_plan') return ['Consultanos por Ayuda si querés sumarlo.'];
  const last = status.lastActivity
    ? `Última actividad: ${formatDateTime(status.lastActivity.at)}${status.lastActivity.summary ? ` (${status.lastActivity.summary})` : ''}`
    : 'Todavía sin actividad';
  return [
    ...(status.state === 'delayed' && status.message ? [status.message] : []),
    last,
    ...(status.nextAt ? [`Próxima: ${formatDateTime(status.nextAt)}`] : []),
  ];
};

interface Props {
  module: ModuleKey;
}

const CARD =
  'flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-outline bg-surface px-4 py-2.5 text-[13px] text-ink-2';

/**
 * «Estado» de un módulo en su pantalla, como lo informa `GET /v3/company/modules`: funcionando (con la última
 * actividad y la próxima), en pausa (con el mensaje de la plataforma), apagado por la empresa o no incluido.
 *
 * - En la plataforma no hay empresa: no se muestra.
 * - Mientras carga la primera vez: una franja con el mismo alto, para que la pantalla no salte.
 * - Si no se pudo leer (y no hay una lectura anterior): un aviso compacto con «Reintentar»; el resto de la pantalla
 *   no depende de esto.
 * - Si la respuesta no trae el módulo, no se muestra: se toma como no habilitado. El back lista todo su catálogo
 *   (también lo apagado y lo que no está en el plan, con su estado), así que sólo falta un módulo que ese back no
 *   conoce; no hay nada que informar de él.
 */
export const ModuleStatusCard = ({ module }: Props) => {
  const context = useCompanyContext();
  const { data, isPending, isError, error, refetch, isFetching } = useCompanyModules();
  if (context === null) return null;
  if (!data) {
    if (isError) {
      return (
        <section aria-label="Estado del módulo" className={CARD}>
          <span className="font-medium text-ink">Estado</span>
          <span role="alert" className="min-w-0 break-words">
            No pudimos leer el estado del módulo. {errorMessage(error)}
          </span>
          <Button variant="secondary" size="sm" loading={isFetching} onClick={() => void refetch()}>
            Reintentar
          </Button>
        </section>
      );
    }
    if (isPending) {
      return (
        <section aria-label="Estado del módulo" aria-busy="true" className={CARD}>
          <span className="font-medium text-ink">Estado</span>
          <span role="status" className="sr-only">
            Cargando el estado del módulo
          </span>
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-4 w-48 max-w-full" />
        </section>
      );
    }
    return null;
  }
  const found = data.find((m) => m.key === module);
  if (!found) return null;
  const { status } = found;
  return (
    <section aria-label={`Estado de ${found.label}`} className={CARD}>
      <span className="font-medium text-ink">Estado</span>
      <Badge label={labelOf(MODULE_STATE, status.state)} />
      {moduleStatusDetail(status).map((text) => (
        <span key={text} className="min-w-0 break-words">
          {text}
        </span>
      ))}
    </section>
  );
};
