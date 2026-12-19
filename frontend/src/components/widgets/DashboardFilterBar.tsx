import { useState } from 'react';
import { Calendar, Filter, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type { FilterOption, MetricFilter } from '../../types';

export interface ActiveDashboardFilters {
  categoricalValues: Record<string, string>;
  numericMin: Record<string, string>;
  numericMax: Record<string, string>;
  dateField: string;
  dateFrom: string;
  dateTo: string;
}

export const EMPTY_FILTERS: ActiveDashboardFilters = {
  categoricalValues: {},
  numericMin: {},
  numericMax: {},
  dateField: '',
  dateFrom: '',
  dateTo: '',
};

export function toRuntimeFilterList(state: ActiveDashboardFilters): MetricFilter[] {
  const list: MetricFilter[] = [];
  for (const [field, value] of Object.entries(state.categoricalValues)) {
    if (value && value.trim()) {
      list.push({ field, operator: 'EQ', value: value.trim() });
    }
  }
  for (const [field, minVal] of Object.entries(state.numericMin)) {
    if (minVal && minVal.trim()) {
      list.push({ field, operator: 'GTE', value: minVal.trim() });
    }
  }
  for (const [field, maxVal] of Object.entries(state.numericMax)) {
    if (maxVal && maxVal.trim()) {
      list.push({ field, operator: 'LTE', value: maxVal.trim() });
    }
  }
  return list;
}

interface DashboardFilterBarProps {
  filterFields: FilterOption[];
  applied: ActiveDashboardFilters;
  loading: boolean;
  onApply: (next: ActiveDashboardFilters) => void;
  onReset: () => void;
}

export function DashboardFilterBar({
  filterFields,
  applied,
  loading,
  onApply,
  onReset,
}: DashboardFilterBarProps) {
  const [draft, setDraft] = useState<ActiveDashboardFilters>(applied);
  const [expanded, setExpanded] = useState(true);

  const categoricalFields = filterFields.filter(
    (f) => (f.categorical || f.dataType === 'BOOLEAN') && f.distinctValues.length > 0
  );
  const dateFields = filterFields.filter((f) => f.dateCompatible);
  const numericFields = filterFields.filter((f) => f.numeric && f.minValue !== null && f.maxValue !== null);

  const activeCount =
    Object.values(applied.categoricalValues).filter(Boolean).length +
    Object.values(applied.numericMin).filter(Boolean).length +
    Object.values(applied.numericMax).filter(Boolean).length +
    (applied.dateField && (applied.dateFrom || applied.dateTo) ? 1 : 0);

  const handleClearAll = () => {
    setDraft(EMPTY_FILTERS);
    onReset();
  };

  if (filterFields.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Interactive Dashboard Filters"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 shadow-sm space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-blue-500/15 text-blue-500 flex items-center justify-center">
            <Filter className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Interactive Filters</h2>
              {activeCount > 0 && (
                <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[11px] font-semibold text-blue-400">
                  {activeCount} active
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Filters recalculate every KPI, chart, and table directly via backend Criteria queries.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-navy-800"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {expanded ? 'Hide Controls' : 'Show Controls'}
          </button>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
            >
              <X className="w-3.5 h-3.5" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {categoricalFields.slice(0, 6).map((field) => (
              <div key={`${field.datasetId}-${field.normalizedName}`}>
                <label
                  htmlFor={`filter-cat-${field.normalizedName}`}
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
                >
                  {field.columnName}
                </label>
                <select
                  id={`filter-cat-${field.normalizedName}`}
                  value={draft.categoricalValues[field.normalizedName] ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      categoricalValues: {
                        ...prev.categoricalValues,
                        [field.normalizedName]: e.target.value,
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All {field.columnName}</option>
                  {field.distinctValues.map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              </div>
            ))}

            {dateFields.length > 0 && (
              <>
                <div>
                  <label
                    htmlFor="filter-date-field"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Date Field
                  </label>
                  <select
                    id="filter-date-field"
                    value={draft.dateField || dateFields[0].normalizedName}
                    onChange={(e) => setDraft((prev) => ({ ...prev, dateField: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {dateFields.map((df) => (
                      <option key={df.normalizedName} value={df.normalizedName}>
                        {df.columnName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="filter-date-from"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
                  >
                    From Date
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                    <input
                      id="filter-date-from"
                      type="date"
                      value={draft.dateFrom}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          dateField: prev.dateField || dateFields[0].normalizedName,
                          dateFrom: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-800 pl-8 pr-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="filter-date-to"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
                  >
                    To Date
                  </label>
                  <input
                    id="filter-date-to"
                    type="date"
                    value={draft.dateTo}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        dateField: prev.dateField || dateFields[0].normalizedName,
                        dateTo: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </>
            )}

            {numericFields.slice(0, 2).map((nf) => (
              <div key={`num-${nf.normalizedName}`} className="sm:col-span-2 lg:col-span-1">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  {nf.columnName} Range ({nf.minValue}–{nf.maxValue})
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="any"
                    aria-label={`${nf.columnName} min`}
                    placeholder={`Min (${nf.minValue})`}
                    value={draft.numericMin[nf.normalizedName] ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        numericMin: { ...prev.numericMin, [nf.normalizedName]: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    step="any"
                    aria-label={`${nf.columnName} max`}
                    placeholder={`Max (${nf.maxValue})`}
                    value={draft.numericMax[nf.normalizedName] ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        numericMax: { ...prev.numericMax, [nf.normalizedName]: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(applied.categoricalValues)
                .filter(([, v]) => Boolean(v))
                .map(([field, val]) => (
                  <span
                    key={`pill-${field}`}
                    className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 border border-blue-500/30 px-2.5 py-0.5 text-[11px] text-blue-300"
                  >
                    {field}: <strong>{val}</strong>
                  </span>
                ))}
              {applied.dateField && (applied.dateFrom || applied.dateTo) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 border border-purple-500/30 px-2.5 py-0.5 text-[11px] text-purple-300">
                  {applied.dateField}: {applied.dateFrom || '...'} → {applied.dateTo || '...'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Filters
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => onApply(draft)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60 shadow-sm"
              >
                <Filter className="w-3.5 h-3.5" />
                {loading ? 'Applying...' : 'Apply Filters'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
