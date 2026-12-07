import { Badge, EmptyState } from '../../../../common/components/ui';
import type { ProcessRun } from '../../../../services/api/types';
import { formatDateTime } from '../../../../utils/format';
import { PROCESS_RUN_STATUS, PROCESS_RUN_TRIGGER, labelOf } from '../../../../utils/statusLabels';
import { counterEntries, formatDuration } from '../../../Configuration/processMonitorRules';
import { isPausedRun } from '../monitoringRules';

interface Props {
  runs: ProcessRun[];
  onOpen: (runId: string) => void;
}

/** Las últimas corridas de un proceso: cada una abre su detalle. */
export const RunsList = ({ runs, onOpen }: Props) => {
  if (runs.length === 0) {
    return <EmptyState compact title="Sin corridas" description="Este proceso todavía no registró ninguna corrida." />;
  }
  return (
    <ul className="divide-y divide-outline">
      {runs.map((run) => {
        const counters = counterEntries(run.counters)
          .map((c) => `${c.label}: ${c.value}`)
          .join(' · ');
        return (
          <li key={run.id}>
            <button
              type="button"
              onClick={() => onOpen(run.id)}
              aria-label={`Ver la corrida del ${formatDateTime(run.startedAt)}`}
              className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg px-2 py-2.5 text-left hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{formatDateTime(run.startedAt)}</span>
                <span className="block truncate text-xs text-muted">
                  {PROCESS_RUN_TRIGGER[run.trigger]} · {formatDuration(run.durationMs)}
                  {counters && ` · ${counters}`}
                </span>
                {run.error && <span className="block truncate text-xs text-danger">{run.error}</span>}
              </span>
              <Badge
                label={
                  isPausedRun(run)
                    ? { text: 'Salteada (en pausa)', tone: 'warn' }
                    : labelOf(PROCESS_RUN_STATUS, run.status)
                }
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
};
