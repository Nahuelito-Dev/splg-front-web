import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatAxis, useTooltipStyle } from '../../../../common/components/ui/chartColors';
import { useChartPalette } from '../../../../theme/useChartPalette';
import { formatDateTime, formatNumber } from '../../../../utils/format';
import type { BucketPoint } from '../integrationRules';

interface Props {
  points: BucketPoint[];
  granularity: 'hour' | 'day';
}

const CALLS = 'Llamadas';
const FAILURES = 'Fallas';

const axisLabel = (bucket: string, granularity: Props['granularity']): string => {
  const date = new Date(bucket);
  const day = new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  });
  if (granularity === 'day') return day.format(date);
  const hour = new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Argentina/Buenos_Aires',
  });
  return `${day.format(date)} ${hour.format(date)}`;
};

/** Llamadas (barras) y fallas (línea) por hora o por día, sumando las operaciones. Los lectores leen la tabla de abajo. */
export const IntegrationChart = ({ points, granularity }: Props) => {
  const palette = useChartPalette();
  const tooltipStyle = useTooltipStyle();
  const data = points.map((point) => ({ ...point, label: axisLabel(point.bucket, granularity) }));
  const total = points.reduce((acc, p) => ({ calls: acc.calls + p.calls, failures: acc.failures + p.failures }), {
    calls: 0,
    failures: 0,
  });

  return (
    <div className="grid gap-2">
      <div
        className="h-72"
        role="img"
        aria-label={`Llamadas y fallas por ${granularity === 'hour' ? 'hora' : 'día'}: ${formatNumber(total.calls)} llamadas y ${formatNumber(total.failures)} fallas en el período`}
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 288 }}>
          <ComposedChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={palette.grid} />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              minTickGap={24}
              tick={{ fill: palette.axis, fontSize: 11.5 }}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fill: palette.axis, fontSize: 11.5 }}
              tickFormatter={(v: number) => formatAxis(v)}
            />
            <Tooltip<number, string>
              contentStyle={tooltipStyle}
              cursor={{ fill: palette.cursor }}
              labelFormatter={(_, payload) => {
                const bucket = (payload?.[0]?.payload as BucketPoint | undefined)?.bucket;
                return bucket ? formatDateTime(bucket) : '';
              }}
              formatter={(value, name) => [formatNumber(Number(value)), name]}
            />
            <Legend wrapperStyle={{ fontSize: 12, color: palette.ink }} />
            <Bar dataKey="calls" name={CALLS} fill={palette.primary} radius={[4, 4, 0, 0]} maxBarSize={18} />
            <Line
              dataKey="failures"
              name={FAILURES}
              type="monotone"
              stroke={palette.danger}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        <table>
          <caption>Llamadas y fallas por {granularity === 'hour' ? 'hora' : 'día'}</caption>
          <thead>
            <tr>
              <th scope="col">Desde</th>
              <th scope="col">{CALLS}</th>
              <th scope="col">{FAILURES}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.bucket}>
                <th scope="row">{formatDateTime(point.bucket)}</th>
                <td>{formatNumber(point.calls)}</td>
                <td>{formatNumber(point.failures)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
