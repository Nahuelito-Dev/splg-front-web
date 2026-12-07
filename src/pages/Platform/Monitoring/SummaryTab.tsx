import { CircleCheck, Gauge, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Card, CardHeader, EmptyState, cx } from '../../../common/components/ui';
import type { PlatformProcessV3 } from '../../../services/api/types';
import { attentionItems, formatRate, rateTone, sloByModule, type RateTone } from './monitoringRules';
import { processUrl } from './monitoringUrls';

const RATE_TEXT: Record<RateTone, string> = {
  success: 'text-success',
  warn: 'text-warn',
  danger: 'text-danger',
  neutral: 'text-muted',
};

/** El objetivo de un módulo es el más exigente de sus procesos. */
const targetOf = (processes: PlatformProcessV3[], module: string, pick: 'success' | 'punctuality'): number =>
  Math.max(...processes.filter((p) => (p.module ?? 'Núcleo') === module).map((p) => p.slo.target[pick]), 0);

/**
 * La primera mirada del monitoreo: lo que necesita atención ahora (de lo más grave a lo menos) y cómo viene la semana
 * de cada módulo contra su objetivo de servicio.
 */
export const SummaryTab = ({ processes }: { processes: PlatformProcessV3[] }) => {
  const attention = attentionItems(processes);
  const modules = sloByModule(processes);
  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-6">
        <CardHeader
          title="Lo que necesita atención"
          subtitle="Procesos atrasados, que fallaron o quedaron colgados, empresas en pausa automática y lo que está en pausa."
          icon={<TriangleAlert />}
        />
        {attention.length === 0 ? (
          <EmptyState
            compact
            icon={CircleCheck}
            title="Todo en orden"
            description="Ningún proceso pide atención y no hay nada en pausa."
          />
        ) : (
          <ul className="divide-y divide-outline">
            {attention.map((item) => (
              <li key={item.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                <div className="min-w-0">
                  <Link
                    to={processUrl(item.process)}
                    className="text-sm font-medium text-ink hover:text-primary-strong hover:underline"
                  >
                    {item.title}
                  </Link>
                  <p className="text-xs text-muted">{item.text}</p>
                </div>
                <Badge
                  label={{
                    text:
                      item.kind === 'alert'
                        ? 'Alerta'
                        : item.kind === 'circuit'
                          ? 'Pausa automática'
                          : item.kind === 'budget'
                            ? 'Sin margen'
                            : 'En pausa',
                    tone: item.tone,
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-4 sm:p-6">
        <CardHeader
          title="Objetivo de servicio por módulo"
          subtitle="Promedio de los últimos 7 días de los procesos de cada módulo: corridas correctas y corridas a tiempo."
          icon={<Gauge />}
        />
        {modules.length === 0 ? (
          <EmptyState compact title="Sin procesos" description="La API no devolvió ningún proceso." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {modules.map((m) => (
              <li key={m.module} className="rounded-lg border border-outline p-3">
                <p className="text-sm font-semibold text-ink">{m.module}</p>
                <p className="text-xs text-muted">
                  {m.processes} {m.processes === 1 ? 'proceso' : 'procesos'}
                </p>
                <dl className="mt-2 grid grid-cols-2 gap-2">
                  <div>
                    <dt className="text-xs text-muted">Éxito</dt>
                    <dd
                      className={cx(
                        'text-base font-semibold tabular-nums',
                        RATE_TEXT[rateTone(m.success, targetOf(processes, m.module, 'success'))],
                      )}
                    >
                      {formatRate(m.success)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">A tiempo</dt>
                    <dd
                      className={cx(
                        'text-base font-semibold tabular-nums',
                        RATE_TEXT[rateTone(m.punctuality, targetOf(processes, m.module, 'punctuality'))],
                      )}
                    >
                      {formatRate(m.punctuality)}
                    </dd>
                  </div>
                </dl>
                {m.worst && m.worst.slo.success7d !== null && m.worst.slo.success7d < m.worst.slo.target.success && (
                  <p className="mt-2 text-xs text-muted">
                    El más flojo:{' '}
                    <Link to={processUrl(m.worst.process)} className="font-medium text-primary-strong hover:underline">
                      {m.worst.title}
                    </Link>{' '}
                    ({formatRate(m.worst.slo.success7d)})
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};
