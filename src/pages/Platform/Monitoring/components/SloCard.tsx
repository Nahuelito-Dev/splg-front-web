import { Card, CardHeader, cx } from '../../../../common/components/ui';
import type { ProcessDetail } from '../../../../services/api/types';
import { formatRate, rateTone, type RateTone } from '../monitoringRules';

const TONE_TEXT: Record<RateTone, string> = {
  success: 'text-success',
  warn: 'text-warn',
  danger: 'text-danger',
  neutral: 'text-ink',
};
const TONE_BAR: Record<RateTone, string> = {
  success: 'bg-success',
  warn: 'bg-warn',
  danger: 'bg-danger',
  neutral: 'bg-muted',
};

const Rate = ({ label, value, target }: { label: string; value: number | null; target: number }) => (
  <div>
    <dt className="text-xs font-medium text-muted">{label}</dt>
    <dd className={cx('mt-0.5 text-lg font-semibold tabular-nums', TONE_TEXT[rateTone(value, target)])}>
      {formatRate(value)}
    </dd>
  </div>
);

/**
 * El objetivo de servicio del proceso: éxito y puntualidad de 7 y 30 días contra su objetivo, y cuánto queda del
 * margen de fallas de la semana (100 % = no falló nada; 0 % = ya se pasó del objetivo).
 */
export const SloCard = ({ slo }: { slo: ProcessDetail['slo'] }) => {
  const budget = slo.budgetLeft;
  const percent = budget === null ? null : Math.round(Math.max(0, Math.min(1, budget)) * 100);
  const tone: RateTone = percent === null ? 'neutral' : percent === 0 ? 'danger' : percent < 25 ? 'warn' : 'success';
  return (
    <Card className="p-4 sm:p-6">
      <CardHeader
        title="Objetivo de servicio"
        subtitle={`Objetivo: ${formatRate(slo.target.success)} de corridas correctas y ${formatRate(slo.target.punctuality)} a tiempo.`}
      />
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        <Rate label="Éxito (7 días)" value={slo.success7d} target={slo.target.success} />
        <Rate label="Éxito (30 días)" value={slo.success30d} target={slo.target.success} />
        <Rate label="A tiempo (7 días)" value={slo.punctuality7d} target={slo.target.punctuality} />
        <Rate label="A tiempo (30 días)" value={slo.punctuality30d} target={slo.target.punctuality} />
      </dl>
      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-3 text-xs">
          <span className="font-medium text-muted">Margen de fallas que queda esta semana</span>
          <span className={cx('font-semibold tabular-nums', TONE_TEXT[tone])}>
            {percent === null ? 'Sin corridas para medir' : `${percent} %`}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Margen de fallas que queda esta semana"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? undefined}
          aria-valuetext={percent === null ? 'Sin corridas para medir' : `${percent} %`}
          className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-muted"
        >
          <div className={cx('h-full rounded-full', TONE_BAR[tone])} style={{ width: `${percent ?? 0}%` }} />
        </div>
      </div>
    </Card>
  );
};
