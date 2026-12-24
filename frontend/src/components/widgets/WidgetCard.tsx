import { useState } from 'react';
import {
  BarChart3,
  Clock,
  GripVertical,
  MoreVertical,
  Pencil,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { MetricResult, WidgetConfig, WidgetType } from '../../types';
import { formatTimestamp } from '../../utils/format';
import { ErrorBanner, LoadingSkeleton } from '../common/StateViews';
import { WidgetChartRenderer } from '../charts/WidgetChartRenderer';

const QUICK_VIZ_OPTIONS: { value: WidgetType; label: string }[] = [
  { value: 'KPI', label: 'KPI Card' },
  { value: 'BAR', label: 'Bar Chart' },
  { value: 'HORIZONTAL_BAR', label: 'Horizontal Bar' },
  { value: 'LINE', label: 'Line Chart' },
  { value: 'AREA', label: 'Area Chart' },
  { value: 'PIE', label: 'Pie Chart' },
  { value: 'DONUT', label: 'Donut Chart' },
  { value: 'TABLE', label: 'Table' },
];

// Explicit span/start maps keep every class statically detectable while
// allowing the layout engine to emit any 1–12 column span.
const COL_SPAN_CLASS: Record<number, string> = {
  1: 'dash-span-1',
  2: 'dash-span-2',
  3: 'dash-span-3',
  4: 'dash-span-4',
  5: 'dash-span-5',
  6: 'dash-span-6',
  7: 'dash-span-7',
  8: 'dash-span-8',
  9: 'dash-span-9',
  10: 'dash-span-10',
  11: 'dash-span-11',
  12: 'dash-span-12',
};

const COL_START_CLASS: Record<number, string> = {
  1: 'dash-start-1',
  2: 'dash-start-2',
  3: 'dash-start-3',
  4: 'dash-start-4',
  5: 'dash-start-5',
  6: 'dash-start-6',
  7: 'dash-start-7',
  8: 'dash-start-8',
  9: 'dash-start-9',
  10: 'dash-start-10',
  11: 'dash-start-11',
  12: 'dash-start-12',
};

function colSpanClassFor(width: number | undefined): string {
  if (width === undefined || width <= 0) return '';
  const safeSpan = Math.max(1, Math.min(12, Math.round(width)));
  return COL_SPAN_CLASS[safeSpan] ?? '';
}

interface WidgetCardProps {
  widget: WidgetConfig;
  result?: MetricResult;
  error?: string;
  canEdit: boolean;
  editLayoutMode: boolean;
  accentIndex: number;
  overrideColSpan?: number;
  overrideStartCol?: number;
  selectedCrossFilterValue?: string | null;
  onCrossFilterSelect?: (field: string, value: string) => void;
  onDragStart: () => void;
  onDrop: () => void;
  onEdit: () => void;
  onChangeViz: (nextType: WidgetType) => void;
  onResize: (patch: Partial<Pick<WidgetConfig, 'width' | 'height'>>) => void;
  onRefresh: () => void;
  onExplain: () => void;
  onDelete: () => void;
}

export function WidgetCard({
  widget,
  result,
  error,
  canEdit,
  editLayoutMode,
  accentIndex,
  overrideColSpan,
  overrideStartCol,
  selectedCrossFilterValue = null,
  onCrossFilterSelect,
  onDragStart,
  onDrop,
  onEdit,
  onChangeViz,
  onResize,
  onRefresh,
  onExplain,
  onDelete,
}: WidgetCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [vizSubmenuOpen, setVizSubmenuOpen] = useState(false);

  const effectiveWidth = overrideColSpan !== undefined ? overrideColSpan : widget.width;
  const colSpanClass = colSpanClassFor(effectiveWidth);
  const startColClass =
    overrideStartCol != null && overrideStartCol >= 1 && overrideStartCol <= 12
      ? COL_START_CLASS[Math.round(overrideStartCol)] ?? ''
      : '';

  const isKpi = widget.widgetType === 'KPI';
  const heightClass = isKpi
    ? 'min-h-[82px]'
    : widget.height >= 3
    ? 'h-72'
    : widget.height === 1
    ? 'h-48'
    : 'h-56';

  return (
    <article
      draggable={canEdit}
      onDragStart={onDragStart}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      className={`${colSpanClass} ${startColClass} surface relative min-w-0 ${
        isKpi ? 'p-3' : 'p-4'
      } flex flex-col justify-between transition hover:border-indigo-400/40`}
    >
      {/* Card Header */}
      <div className={`flex items-start justify-between gap-2 min-w-0 ${isKpi ? 'mb-1' : 'mb-2.5'}`}>
        <div className="flex items-center gap-1.5 min-w-0">
          {canEdit && (
            <span
              title="Drag to reorder"
              className={`cursor-grab text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ${
                editLayoutMode ? 'text-blue-400' : ''
              }`}
            >
              <GripVertical className="w-3.5 h-3.5" />
            </span>
          )}
          <div className="min-w-0">
            <h3
              title={widget.title}
              className={
                isKpi
                  ? 'text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2'
                  : 'text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate'
              }
            >
              {widget.title}
            </h3>
            {!isKpi && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {widget.metricName} · {widget.datasetName}
              </p>
            )}
          </div>
        </div>

        {/* Actions + Three-dot Menu */}
        <div className="relative flex items-center gap-1 shrink-0">
          {result && (
            <button
              type="button"
              onClick={onExplain}
              title="Explain My Numbers"
              aria-label="Explain My Numbers"
              className={`inline-flex items-center gap-1 rounded-md border border-indigo-400/25 bg-indigo-500/10 ${
                isKpi ? 'p-1' : 'px-2 py-1'
              } text-[11px] font-medium text-indigo-700 hover:bg-indigo-500/15 dark:text-indigo-200`}
            >
              <Sparkles className="w-3 h-3" />
              {!isKpi && <span className="hidden sm:inline">Explain</span>}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setMenuOpen((prev) => !prev);
              setVizSubmenuOpen(false);
            }}
            aria-label={`Widget menu for ${widget.title}`}
            aria-expanded={menuOpen}
            className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-9 z-30 w-52 rounded-xl border border-slate-200 bg-white py-1.5 text-xs shadow-pop dark:border-white/10 dark:bg-[#161E30]"
            >
              {canEdit && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit();
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800"
                >
                  <Pencil className="w-3.5 h-3.5 text-blue-400" />
                  Edit Widget
                </button>
              )}

              {canEdit && (
                <div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setVizSubmenuOpen((prev) => !prev)}
                    className="w-full px-3.5 py-2 text-left flex items-center justify-between text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800"
                  >
                    <span className="flex items-center gap-2.5">
                      <BarChart3 className="w-3.5 h-3.5 text-purple-400" />
                      Change Visualization
                    </span>
                    <span className="text-[10px] text-slate-400">{widget.widgetType}</span>
                  </button>
                  {vizSubmenuOpen && (
                    <div className="mx-2 my-1 rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 p-1 grid grid-cols-2 gap-1">
                      {QUICK_VIZ_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setVizSubmenuOpen(false);
                            onChangeViz(opt.value);
                          }}
                          className={`rounded px-2 py-1 text-[11px] text-left font-medium ${
                            widget.widgetType === opt.value
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-navy-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onRefresh();
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800"
              >
                <RefreshCw className="w-3.5 h-3.5 text-teal-400" />
                Refresh
              </button>

              {result && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onExplain();
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800"
                >
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                  View Metric Details
                </button>
              )}

              {canEdit && (
                <>
                  <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete();
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Widget
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Visualization Body */}
      <div className="flex-1 min-w-0">
        {error ? (
          <ErrorBanner message={error} onRetry={onRefresh} />
        ) : !result ? (
          <LoadingSkeleton rows={1} />
        ) : (
          <WidgetChartRenderer
            widgetType={widget.widgetType}
            result={result}
            heightClass={isKpi ? 'h-auto' : heightClass}
            accentIndex={accentIndex}
            selectedCrossFilterValue={selectedCrossFilterValue}
            onCrossFilterSelect={
              result.explanation.groupByField && onCrossFilterSelect
                ? (label) => onCrossFilterSelect(result.explanation.groupByField!, label)
                : undefined
            }
          />
        )}
      </div>

      {/* Footer: Freshness + Cross-filter hint + Layout Edit Controls */}
      {(!isKpi || editLayoutMode) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3 h-3 text-emerald-500" />
              <span>
                {result
                  ? `${result.fromCache ? 'Cached' : 'Live'} · ${formatTimestamp(result.calculatedAt)}`
                  : 'Loading...'}
              </span>
            </span>
            {selectedCrossFilterValue && (
              <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300">
                Cross-filtering: {selectedCrossFilterValue}
              </span>
            )}
          </div>

          {canEdit && editLayoutMode && (
            <div className="flex items-center gap-1.5">
              <select
                aria-label={`Width for ${widget.title}`}
                value={widget.width}
                onChange={(e) => onResize({ width: Number(e.target.value) })}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-1.5 py-0.5 text-[11px]"
              >
                <option value={3}>3 cols</option>
                <option value={4}>4 cols</option>
                <option value={6}>6 cols</option>
                <option value={8}>8 cols</option>
                <option value={12}>12 cols</option>
              </select>
              <select
                aria-label={`Height for ${widget.title}`}
                value={widget.height}
                onChange={(e) => onResize({ height: Number(e.target.value) })}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-1.5 py-0.5 text-[11px]"
              >
                <option value={1}>Compact</option>
                <option value={2}>Standard</option>
                <option value={3}>Tall</option>
              </select>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
