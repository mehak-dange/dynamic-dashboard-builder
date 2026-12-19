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

interface WidgetCardProps {
  widget: WidgetConfig;
  result?: MetricResult;
  error?: string;
  canEdit: boolean;
  editLayoutMode: boolean;
  accentIndex: number;
  overrideColSpan?: number;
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
  const colSpanClass =
    effectiveWidth === 0
      ? ''
      : effectiveWidth >= 12
      ? 'md:col-span-12'
      : effectiveWidth >= 8
      ? 'md:col-span-8'
      : effectiveWidth >= 6
      ? 'md:col-span-6'
      : effectiveWidth >= 4
      ? 'md:col-span-4'
      : 'md:col-span-3';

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
      className={`${colSpanClass} relative rounded-xl border border-slate-200 dark:border-[#26335E] bg-white dark:bg-[#131C3A] ${
        isKpi ? 'p-3.5' : 'p-4'
      } flex flex-col justify-between shadow-sm hover:border-sky-400/50 dark:hover:border-sky-500/50 transition-all`}
    >
      {/* Card Header */}
      <div className={`flex items-start justify-between gap-2 ${isKpi ? 'mb-1.5' : 'mb-2.5'}`}>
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
              className={`inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 ${
                isKpi ? 'p-1' : 'px-2 py-1'
              } text-[11px] font-semibold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/20`}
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
            className="rounded-lg border border-slate-200 dark:border-slate-700/80 p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-navy-800"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-9 z-30 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162033] shadow-xl py-1.5 text-xs"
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
      <div className="flex-1">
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
        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-[#26335E] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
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
              <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-400">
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
