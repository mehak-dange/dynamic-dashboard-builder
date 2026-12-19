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
import { Database, TrendingUp } from 'lucide-react';
import type { MetricResult, WidgetType } from '../../types';
import { formatNumber } from '../../utils/format';

export const CHART_PALETTE = [
  '#3B82F6', // Electric Blue
  '#8B5CF6', // Vibrant Purple
  '#14B8A6', // Teal
  '#10B981', // Emerald
  '#F97316', // Coral Orange
  '#EC4899', // Magenta
  '#06B6D4', // Cyan
  '#EAB308', // Amber
];

const KPI_ACCENTS = [
  {
    badge: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    glow: 'from-blue-500/20 via-blue-500/5 to-transparent',
    bar: 'bg-blue-500',
    text: 'text-blue-400',
  },
  {
    badge: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
    glow: 'from-teal-500/20 via-teal-500/5 to-transparent',
    bar: 'bg-teal-500',
    text: 'text-teal-400',
  },
  {
    badge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
    glow: 'from-purple-500/20 via-purple-500/5 to-transparent',
    bar: 'bg-purple-500',
    text: 'text-purple-400',
  },
  {
    badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    glow: 'from-emerald-500/20 via-emerald-500/5 to-transparent',
    bar: 'bg-emerald-500',
    text: 'text-emerald-400',
  },
];

const TOOLTIP_STYLE = {
  backgroundColor: '#0F172A',
  border: '1px solid #334155',
  borderRadius: '10px',
  color: '#F8FAFC',
  fontSize: '12px',
  boxShadow: '0 10px 25px rgba(2, 6, 23, 0.5)',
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
      <div className={`relative rounded-xl bg-gradient-to-br ${accent.glow} p-4 flex flex-col justify-between h-full min-h-[120px]`}>
        <div className={`absolute top-0 left-4 right-4 h-0.5 rounded-full ${accent.bar}`} />
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${accent.badge}`}>
            {result.explanation.aggregationType}({result.explanation.metricField})
          </span>
          <TrendingUp className={`w-4 h-4 ${accent.text}`} />
        </div>
        <div className="my-3">
          <p className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
            {formatNumber(result.totalOrSummaryValue)}
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <Database className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{result.explanation.datasetName}</span>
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
    return (
      <div className={`${heightClass} relative`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={result.series}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={isDonut ? 54 : 0}
              outerRadius={86}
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
            <Legend wrapperStyle={{ fontSize: '12px' }} />
          </PieChart>
        </ResponsiveContainer>
        {isDonut && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-6">
            <span className="text-[10px] uppercase tracking-wider text-slate-400">Total</span>
            <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {formatNumber(result.totalOrSummaryValue)}
            </span>
          </div>
        )}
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
              stroke="#3B82F6"
              strokeWidth={3}
              dot={{ r: 4, fill: '#3B82F6', strokeWidth: 2, stroke: '#0F172A' }}
              activeDot={{ r: 6, fill: '#14B8A6' }}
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
                <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.55} />
                <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.04} />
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
              stroke="#8B5CF6"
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
