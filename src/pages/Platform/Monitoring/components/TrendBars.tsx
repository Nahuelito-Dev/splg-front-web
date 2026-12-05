import type { ProcessTrendPoint } from '../../../../services/api/types';
import { formatArgentinaDay } from '../../../../utils/format';

interface Props {
  points: ProcessTrendPoint[];
  /** De qué proceso es, para el nombre accesible. */
  title: string;
}

const HEIGHT = 28;

/** Los últimos 7 días de un proceso en barritas: la altura es cuánto corrió ese día y lo rojo, lo que falló. */
export const TrendBars = ({ points, title }: Props) => {
  const max = Math.max(1, ...points.map((p) => p.ok + p.failed));
  const failed = points.reduce((sum, p) => sum + p.failed, 0);
  const count7d = points.reduce((sum, p) => sum + p.ok + p.failed, 0);
  const summary =
    count7d === 0
      ? `${title}: sin corridas en los últimos 7 días`
      : `${title}: ${count7d} corridas en los últimos 7 días, ${failed} con falla`;
  return (
    <div role="img" aria-label={summary} className="flex items-end gap-[3px]" style={{ height: HEIGHT }}>
      {points.map((point) => {
        const runs = point.ok + point.failed;
        const height = runs === 0 ? 2 : Math.max(4, Math.round((runs / max) * HEIGHT));
        const failedHeight =
          runs === 0 ? 0 : Math.max(point.failed > 0 ? 2 : 0, Math.round((point.failed / runs) * height));
        return (
          <span
            key={point.day}
            title={`${formatArgentinaDay(point.day)}: ${point.ok} bien, ${point.failed} con falla`}
            className="flex w-2 flex-col justify-end overflow-hidden rounded-[2px] bg-surface-muted"
            style={{ height }}
          >
            {runs > 0 && (
              <>
                <span className="block w-full bg-danger" style={{ height: failedHeight }} />
                <span className="block w-full bg-success" style={{ height: height - failedHeight }} />
              </>
            )}
          </span>
        );
      })}
    </div>
  );
};
