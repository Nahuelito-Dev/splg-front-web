import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatAxis, useTooltipStyle } from '../../../../common/components/ui/chartColors';
import type { ProcessSeriesPoint } from '../../../../services/api/types';
import { useChartPalette } from '../../../../theme/useChartPalette';
import { formatDuration } from '../../../Configuration/processMonitorRules';

interface Props {
  points: ProcessSeriesPoint[];
}

/** Duración corta para el eje: 850 ms, 12 s, 5 min, 3 h. */
const formatDurationAxis = (ms: number): string => {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${Math.round(ms / 1000)} s`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} min`;
  return `${Math.round(ms / 3_600_000)} h`;
};

const dayLabel = (day: string): string => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/**
 * Los últimos 30 días de un proceso: corridas por día apiladas por resultado (barras) y la duración del 95 % de las
 * corridas (línea, eje derecho).
 */
export const ProcessSeriesChart = ({ points }: Props) => {
  const palette = useChartPalette();
  const tooltipStyle = useTooltipStyle();
  const data = points.map((p) => ({ ...p, label: dayLabel(p.day) }));
  const counts = points.reduce(
    (acc, p) => ({ runs: acc.runs + p.runs, failed: acc.failed + p.failed, partial: acc.partial + p.partial }),
    { runs: 0, failed: 0, partial: 0 },
  );
  return (
    <div
      className="h-72"
      role="img"
      aria-label={`Corridas de los últimos 30 días: ${counts.runs} corridas, ${counts.failed} fallaron y ${counts.partial} terminaron con errores`}
    >
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 288 }}>
        <ComposedChart data={data} margin={{ top: 8, right: 0, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={palette.grid} />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            minTickGap={16}
            tick={{ fill: palette.axis, fontSize: 11.5 }}
          />
          <YAxis
            yAxisId="runs"
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fill: palette.axis, fontSize: 11.5 }}
            tickFormatter={(v: number) => formatAxis(v)}
          />
          <YAxis
            yAxisId="ms"
            orientation="right"
            axisLine={false}
            tickLine={false}
            width={56}
            tick={{ fill: palette.axis, fontSize: 11.5 }}
            tickFormatter={(v: number) => formatDurationAxis(v)}
          />
          <Tooltip<number, string>
            contentStyle={tooltipStyle}
            cursor={{ fill: palette.cursor }}
            formatter={(value, name) => [name === 'Duración (p95)' ? formatDuration(Number(value)) : value, name]}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: palette.ink }} />
          <Bar yAxisId="runs" dataKey="ok" name="Correctas" stackId="runs" fill={palette.success} maxBarSize={18} />
          <Bar yAxisId="runs" dataKey="partial" name="Con errores" stackId="runs" fill={palette.warn} maxBarSize={18} />
          <Bar yAxisId="runs" dataKey="failed" name="Fallaron" stackId="runs" fill={palette.danger} maxBarSize={18} />
          <Line
            yAxisId="ms"
            dataKey="p95Ms"
            name="Duración (p95)"
            type="monotone"
            stroke={palette.primary}
            strokeWidth={2}
            dot={false}
            connectNulls
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
