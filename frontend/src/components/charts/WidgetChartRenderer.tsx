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
import { TrendingUp } from 'lucide-react';
import type { MetricResult, WidgetType } from '../../types';
import { formatNumber } from '../../utils/format';

export const CHART_PALETTE = [
  '#38BDF8', // Sky Cyan
  '#3B82F6', // Electric Blue
  '#6366F1', // Indigo
  '#22D3EE', // Bright Cyan
  '#0EA5E9', // Ocean Blue
  '#8B5CF6', // Violet
  '#14B8A6', // Teal
  '#1D4ED8', // Deep Royal Blue
];

const KPI_ACCENTS = [
  {
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    glow: 'from-sky-500/15 via-sky-500/5 to-transparent',
    bar: 'bg-sky-400',
    text: 'text-sky-400',
  },
  {
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    glow: 'from-cyan-500/15 via-cyan-500/5 to-transparent',
    bar: 'bg-cyan-400',
    text: 'text-cyan-400',
  },
  {
    badge: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    glow: 'from-blue-500/15 via-blue-500/5 to-transparent',
    bar: 'bg-blue-400',
    text: 'text-blue-400',
  },
  {
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    glow: 'from-indigo-500/15 via-indigo-500/5 to-transparent',
    bar: 'bg-indigo-400',
    text: 'text-indigo-400',
  },
];

const TOOLTIP_STYLE = {
  backgroundColor: '#0B1228',
  border: '1px solid #26335E',
  borderRadius: '10px',
  color: '#F8FAFC',
  fontSize: '12px',
  boxShadow: '0 10px 25px rgba(2, 6, 23, 0.6)',
};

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
      <div className={`relative rounded-lg bg-gradient-to-br ${accent.glow} px-3 py-2.5 flex flex-col justify-between h-full min-h-[74px]`}>
        <div className={`absolute top-0 left-3 right-3 h-0.5 rounded-full ${accent.bar}`} />
        <div className="flex items-baseline justify-between gap-2 pt-0.5">
          <p className="text-2xl xl:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white tabular-nums leading-tight">
            {formatNumber(result.totalOrSummaryValue)}
          </p>
          <TrendingUp className={`w-4 h-4 shrink-0 ${accent.text}`} />
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-1.5">
          <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider truncate ${accent.badge}`}>
            {result.explanation.aggregationType}({result.explanation.metricField})
          </span>
        </div>
      </div>
    );
  }

  if (result.series.length === 0) {
    return (
      <div className={`${heightClass} flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700/80 text-center px-4`}>
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No matching data</p>
        <p className="text-xs text-slate-400 mt-1">Adjust active dashboard filters or inspect the dataset.</p>
      </div>
    );
  }

  if (widgetType === 'TABLE') {
    return (
      <div className={`${heightClass} overflow-auto rounded-xl border border-slate-200 dark:border-slate-800`}>
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-slate-100 dark:bg-navy-800 text-xs uppercase text-slate-600 dark:text-slate-300">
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
                      ? 'bg-blue-500/15'
                      : 'hover:bg-slate-50 dark:hover:bg-navy-800/50'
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
      <div className={`${heightClass} flex flex-col justify-between gap-2`}>
        <div className="relative flex-1 min-h-[145px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={result.series}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius={isDonut ? 44 : 0}
                outerRadius={70}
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
        <div className="max-h-20 overflow-y-auto space-y-1 pr-1 text-[11px]">
          {result.series.slice(0, 6).map((item, idx) => {
            const pct = totalSum > 0 ? ((Math.max(0, item.value) / totalSum) * 100).toFixed(1) : '0.0';
            return (
              <button
                key={`${item.label}-${idx}`}
                type="button"
                onClick={() => handleLabelClick(item.label)}
                className={`flex w-full items-center justify-between gap-2 rounded px-1.5 py-0.5 text-left transition hover:bg-slate-800/60 ${
                  canCrossFilter ? 'cursor-pointer' : 'cursor-default'
                }`}
                style={{ opacity: cellOpacity(item.label) }}
              >
                <span className="flex min-w-0 items-center gap-1.5 text-slate-300">
                  <span
                    className="h-2 w-2 shrink-0 rounded-sm"
                    style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                  <span className="font-semibold text-white">{formatNumber(item.value)}</span>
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
            <CartesianGrid strokeDasharray="3 3" stroke="#475569" opacity={0.25} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number) => formatNumber(Number(val))} />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Line
              type="monotone"
              dataKey="value"
              name={result.metricName}
              stroke="#38BDF8"
              strokeWidth={3}
              dot={{ r: 3.5, fill: '#38BDF8', strokeWidth: 2, stroke: '#0B1228' }}
              activeDot={{ r: 6, fill: '#22D3EE' }}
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
                <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.5} />
                <stop offset="95%" stopColor="#6366F1" stopOpacity={0.04} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#475569" opacity={0.25} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number) => formatNumber(Number(val))} />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Area
              type="monotone"
              dataKey="value"
              name={result.metricName}
              stroke="#38BDF8"
              strokeWidth={2.5}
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
            <CartesianGrid strokeDasharray="3 3" stroke="#475569" opacity={0.25} horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
            <YAxis
              type="category"
              dataKey="label"
              width={110}
              tick={{ fontSize: 11, fill: '#CBD5E1' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number) => formatNumber(Number(val))} />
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
          <CartesianGrid strokeDasharray="3 3" stroke="#475569" opacity={0.25} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: number) => formatNumber(Number(val))} />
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
