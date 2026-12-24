import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MetricResult, WidgetType } from '../../types';
import { formatNumber } from '../../utils/format';

export const CHART_PALETTE = [
  '#818CF8',
  '#2DD4BF',
  '#A78BFA',
  '#60A5FA',
  '#34D399',
  '#C4B5FD',
  '#5EEAD4',
  '#6366F1',
];

const KPI_ACCENTS = [
  { badge: 'bg-indigo-500/10 text-indigo-200 border-indigo-400/25', bar: 'bg-indigo-400' },
  { badge: 'bg-teal-500/10 text-teal-200 border-teal-400/25', bar: 'bg-teal-400' },
  { badge: 'bg-violet-500/10 text-violet-200 border-violet-400/25', bar: 'bg-violet-400' },
  { badge: 'bg-sky-500/10 text-sky-200 border-sky-400/25', bar: 'bg-sky-400' },
];

const TOOLTIP_STYLE = {
  backgroundColor: '#101827',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: '10px',
  color: '#F8FAFC',
  fontSize: '12px',
  boxShadow: '0 16px 40px rgba(2, 6, 23, 0.45)',
};

const AXIS_TICK = { fontSize: 11, fill: '#94A3B8' };
const LEGEND_STYLE = { fontSize: '12px', color: '#CBD5E1', paddingTop: '4px' };
const GRID_STROKE = 'rgba(148, 163, 184, 0.16)';

function formatAxisTick(value: number): string {
  const abs = Math.abs(Number(value));
  if (!Number.isFinite(abs)) return '';
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${(value / 1_000).toFixed(1)}K`;
  return formatNumber(value);
}

interface WidgetChartRendererProps {
  widgetType: WidgetType;
  result: MetricResult;
  heightClass?: string;
  accentIndex?: number;
  selectedCrossFilterValue?: string | null;
  onCrossFilterSelect?: (label: string) => void;
}

export function WidgetChartRenderer({
  widgetType,
  result,
  heightClass = 'h-64',
  accentIndex = 0,
  selectedCrossFilterValue = null,
  onCrossFilterSelect,
}: WidgetChartRendererProps) {
  const accent = KPI_ACCENTS[accentIndex % KPI_ACCENTS.length];
  const canCrossFilter = Boolean(onCrossFilterSelect && result.explanation.groupByField);

  const cellOpacity = (label: string) => {
    if (!selectedCrossFilterValue) return 1;
    return label.toLowerCase() === selectedCrossFilterValue.toLowerCase() ? 1 : 0.35;
  };

  const handleLabelClick = (rawLabel: unknown) => {
    if (!canCrossFilter || !onCrossFilterSelect || typeof rawLabel !== 'string') return;
    if (rawLabel === '(Blank)') return;
    onCrossFilterSelect(rawLabel);
  };

  if (widgetType === 'KPI') {
    return (
      <div className="relative flex h-full min-h-[58px] flex-col justify-between rounded-lg bg-white/[0.02] px-1 py-1">
        <div className={`absolute left-0 top-1 h-8 w-0.5 rounded-full ${accent.bar}`} />
        <p className="pl-2.5 text-xl font-semibold leading-tight tracking-tight text-slate-900 tabular-nums dark:text-white xl:text-[1.65rem]">
          {formatNumber(result.totalOrSummaryValue)}
        </p>
        <div className="mt-1.5 pl-2.5">
          <span className={`inline-flex max-w-full items-center truncate rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${accent.badge}`}>
            {result.explanation.aggregationType}({result.explanation.metricField})
          </span>
        </div>
      </div>
    );
  }

  if (result.series.length === 0) {
    return (
      <div className={`${heightClass} flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 text-center dark:border-white/10`}>
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No matching data</p>
        <p className="text-xs text-slate-400 mt-1">Adjust active dashboard filters or inspect the dataset.</p>
      </div>
    );
  }

  if (widgetType === 'TABLE') {
    return (
      <div className={`${heightClass} overflow-auto rounded-xl border border-slate-200 dark:border-white/10`}>
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-slate-100 text-xs uppercase tracking-wide text-slate-600 dark:bg-[#182033] dark:text-slate-300">
            <tr>
              <th className="px-3.5 py-2.5 font-semibold">
                {result.explanation.groupByField || 'Metric'}
              </th>
              <th className="px-3.5 py-2.5 font-semibold text-right">
                {result.explanation.aggregationType}({result.explanation.metricField})
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {result.series.map((row, idx) => {
              const isSelected =
                selectedCrossFilterValue &&
                row.label.toLowerCase() === selectedCrossFilterValue.toLowerCase();
              return (
                <tr
                  key={`${row.label}-${idx}`}
                  onClick={() => handleLabelClick(row.label)}
                  className={`transition-colors ${canCrossFilter ? 'cursor-pointer' : ''} ${
                    isSelected
                      ? 'bg-indigo-500/15'
                      : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <td className="px-3.5 py-2 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <span
                      className="inline-block w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                    />
                    <span>{row.label}</span>
                  </td>
                  <td className="px-3.5 py-2 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatNumber(row.value)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  if (widgetType === 'PIE' || widgetType === 'DONUT') {
    const isDonut = widgetType === 'DONUT';
    const totalSum = result.series.reduce((acc, item) => acc + Math.max(0, item.value), 0);
    return (
      <div className={`${heightClass} flex flex-col justify-between gap-2 overflow-hidden`}>
        <div className="relative flex-1 min-h-[135px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={result.series}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius={isDonut ? 40 : 0}
                outerRadius={62}
                paddingAngle={isDonut ? 3 : 1}
                stroke="none"
                onClick={(entry) => handleLabelClick((entry as { label?: string })?.label)}
                className={canCrossFilter ? 'cursor-pointer' : undefined}
              >
                {result.series.map((entry, index) => (
                  <Cell
                    key={index}
                    fill={CHART_PALETTE[index % CHART_PALETTE.length]}
                    fillOpacity={cellOpacity(entry.label)}
                  />
                ))}
              </Pie>
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number) => formatNumber(Number(val))} />
            </PieChart>
          </ResponsiveContainer>
          {isDonut && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[10px] uppercase tracking-wider text-slate-400">Total</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                {formatNumber(result.totalOrSummaryValue)}
              </span>
            </div>
          )}
        </div>
        <div className="max-h-20 overflow-y-auto overflow-x-hidden space-y-0.5 pr-1 text-[11px]">
          {result.series.slice(0, 6).map((item, idx) => {
            const pct = totalSum > 0 ? ((Math.max(0, item.value) / totalSum) * 100).toFixed(1) : '0.0';
            return (
              <button
                key={`${item.label}-${idx}`}
                type="button"
                onClick={() => handleLabelClick(item.label)}
                className={`flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-0.5 text-left transition hover:bg-white/[0.04] ${
                  canCrossFilter ? 'cursor-pointer' : 'cursor-default'
                }`}
                style={{ opacity: cellOpacity(item.label) }}
              >
                <span className="flex min-w-0 items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                  <span className="font-semibold text-slate-900 dark:text-white">{formatNumber(item.value)}</span>
                  <span className="w-10 text-right text-slate-400">{pct}%</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (widgetType === 'LINE') {
    return (
      <div className={heightClass}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={result.series}
            margin={{ top: 10, right: 18, left: 0, bottom: 8 }}
            onClick={(state) => {
              const label = state?.activeLabel;
              if (label) handleLabelClick(String(label));
            }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={formatAxisTick} width={48} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number) => formatNumber(Number(val))} />
            <Legend wrapperStyle={LEGEND_STYLE} />
            <Line
              type="monotone"
              dataKey="value"
              name={result.metricName}
              stroke="#818CF8"
              strokeWidth={2.25}
              dot={{ r: 3, fill: '#818CF8', strokeWidth: 0 }}
              activeDot={{ r: 5, fill: '#C4B5FD' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (widgetType === 'AREA') {
    const gradientId = `areaGrad-${result.metricId ?? accentIndex}`;
    return (
      <div className={heightClass}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={result.series}
            margin={{ top: 10, right: 18, left: 0, bottom: 8 }}
            onClick={(state) => {
              const label = state?.activeLabel;
              if (label) handleLabelClick(String(label));
            }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#818CF8" stopOpacity={0.38} />
                <stop offset="95%" stopColor="#818CF8" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={formatAxisTick} width={48} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number) => formatNumber(Number(val))} />
            <Legend wrapperStyle={LEGEND_STYLE} />
            <Area
              type="monotone"
              dataKey="value"
              name={result.metricName}
              stroke="#818CF8"
              strokeWidth={2}
              fillOpacity={1}
              fill={`url(#${gradientId})`}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (widgetType === 'HORIZONTAL_BAR') {
    return (
      <div className={heightClass}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={result.series} layout="vertical" margin={{ top: 8, right: 20, left: 10, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} horizontal={false} />
            <XAxis type="number" tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={formatAxisTick} />
            <YAxis
              type="category"
              dataKey="label"
              width={108}
              tick={{ fontSize: 11, fill: '#CBD5E1' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number) => formatNumber(Number(val))} />
            <Legend wrapperStyle={LEGEND_STYLE} />
            <Bar
              dataKey="value"
              name={result.metricName}
              radius={[0, 6, 6, 0]}
              onClick={(entry) => handleLabelClick((entry as { label?: string })?.label)}
              className={canCrossFilter ? 'cursor-pointer' : undefined}
            >
              {result.series.map((entry, index) => (
                <Cell
                  key={index}
                  fill={CHART_PALETTE[index % CHART_PALETTE.length]}
                  fillOpacity={cellOpacity(entry.label)}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className={heightClass}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={result.series} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={formatAxisTick} width={48} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number) => formatNumber(Number(val))} />
          <Legend wrapperStyle={LEGEND_STYLE} />
          <Bar
            dataKey="value"
            name={result.metricName}
            radius={[6, 6, 0, 0]}
            onClick={(entry) => handleLabelClick((entry as { label?: string })?.label)}
            className={canCrossFilter ? 'cursor-pointer' : undefined}
          >
            {result.series.map((entry, index) => (
              <Cell
                key={index}
                fill={CHART_PALETTE[index % CHART_PALETTE.length]}
                fillOpacity={cellOpacity(entry.label)}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
