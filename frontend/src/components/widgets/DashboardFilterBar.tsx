import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Filter,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type { FilterOption, MetricFilter } from '../../types';

export type DatePresetKey =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'this_year'
  | 'custom';

export interface CrossFilterState {
  field: string;
  value: string;
  sourceWidgetId: number;
  sourceWidgetTitle: string;
}

export interface ActiveDashboardFilters {
  categoricalValues: Record<string, string[]>;
  textFilters: Record<string, string>;
  numericRanges: Record<string, { min: string; max: string }>;
  dateField: string;
  datePreset: DatePresetKey;
  dateFrom: string;
  dateTo: string;
}

export const EMPTY_FILTERS: ActiveDashboardFilters = {
  categoricalValues: {},
  textFilters: {},
  numericRanges: {},
  dateField: '',
  datePreset: 'all',
  dateFrom: '',
  dateTo: '',
};

const DATE_PRESET_LABELS: Record<DatePresetKey, string> = {
  all: 'All Dates',
  today: 'Today',
  yesterday: 'Yesterday',
  this_week: 'This Week',
  last_week: 'Last Week',
  this_month: 'This Month',
  last_month: 'Last Month',
  this_quarter: 'This Quarter',
  this_year: 'This Year',
  custom: 'Custom Date Range',
};

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function computeDatePresetRange(
  preset: DatePresetKey,
  referenceDate: Date = new Date()
): { from: string; to: string } {
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  switch (preset) {
    case 'today': {
      const iso = formatLocalDate(today);
      return { from: iso, to: iso };
    }
    case 'yesterday': {
      const y = new Date(today);
      y.setDate(today.getDate() - 1);
      const iso = formatLocalDate(y);
      return { from: iso, to: iso };
    }
    case 'this_week': {
      const dayOfWeek = today.getDay(); // 0=Sun..6=Sat -> Monday start
      const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const start = new Date(today);
      start.setDate(today.getDate() - diffToMonday);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { from: formatLocalDate(start), to: formatLocalDate(end) };
    }
    case 'last_week': {
      const dayOfWeek = today.getDay();
      const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const start = new Date(today);
      start.setDate(today.getDate() - diffToMonday - 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { from: formatLocalDate(start), to: formatLocalDate(end) };
    }
    case 'this_month': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      return { from: formatLocalDate(start), to: formatLocalDate(end) };
    }
    case 'last_month': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: formatLocalDate(start), to: formatLocalDate(end) };
    }
    case 'this_quarter': {
      const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
      const start = new Date(today.getFullYear(), quarterStartMonth, 1);
      const end = new Date(today.getFullYear(), quarterStartMonth + 3, 0);
      return { from: formatLocalDate(start), to: formatLocalDate(end) };
    }
    case 'this_year': {
      const start = new Date(today.getFullYear(), 0, 1);
      const end = new Date(today.getFullYear(), 11, 31);
      return { from: formatLocalDate(start), to: formatLocalDate(end) };
    }
    case 'all':
    case 'custom':
    default:
      return { from: '', to: '' };
  }
}

export function sanitizeFiltersForFields(
  filters: ActiveDashboardFilters,
  fields: FilterOption[]
): ActiveDashboardFilters {
  const fieldMap = new Map(fields.map((f) => [f.columnName, f]));
  const categoricalValues: Record<string, string[]> = {};
  Object.entries(filters.categoricalValues || {}).forEach(([col, vals]) => {
    if (fieldMap.has(col) && Array.isArray(vals) && vals.length > 0) {
      categoricalValues[col] = vals;
    }
  });

  const textFilters: Record<string, string> = {};
  Object.entries(filters.textFilters || {}).forEach(([col, val]) => {
    if (fieldMap.has(col) && typeof val === 'string' && val.trim()) {
      textFilters[col] = val;
    }
  });

  const numericRanges: Record<string, { min: string; max: string }> = {};
  Object.entries(filters.numericRanges || {}).forEach(([col, range]) => {
    if (fieldMap.has(col) && range && (range.min || range.max)) {
      numericRanges[col] = range;
    }
  });

  const validDateField =
    filters.dateField && fieldMap.get(filters.dateField)?.dateCompatible
      ? filters.dateField
      : fields.find((f) => f.dateCompatible)?.columnName || '';

  return {
    categoricalValues,
    textFilters,
    numericRanges,
    dateField: validDateField,
    datePreset: filters.datePreset || 'all',
    dateFrom: validDateField ? filters.dateFrom || '' : '',
    dateTo: validDateField ? filters.dateTo || '' : '',
  };
}

export function toRuntimeFilterList(
  filters: ActiveDashboardFilters,
  crossFilter?: CrossFilterState | null
): MetricFilter[] {
  const list: MetricFilter[] = [];

  Object.entries(filters.categoricalValues || {}).forEach(([field, values]) => {
    const cleaned = (values || []).map((v) => v.trim()).filter(Boolean);
    if (cleaned.length === 1) {
      list.push({ field, operator: 'EQ', value: cleaned[0] });
    } else if (cleaned.length > 1) {
      list.push({ field, operator: 'IN', values: cleaned });
    }
  });

  Object.entries(filters.textFilters || {}).forEach(([field, value]) => {
    const trimmed = (value || '').trim();
    if (trimmed) {
      list.push({ field, operator: 'CONTAINS', value: trimmed });
    }
  });

  Object.entries(filters.numericRanges || {}).forEach(([field, range]) => {
    if (range.min && range.min.trim()) {
      list.push({ field, operator: 'GTE', value: range.min.trim() });
    }
    if (range.max && range.max.trim()) {
      list.push({ field, operator: 'LTE', value: range.max.trim() });
    }
  });

  if (crossFilter && crossFilter.field && crossFilter.value) {
    list.push({
      field: crossFilter.field,
      operator: 'EQ',
      value: crossFilter.value,
    });
  }

  return list;
}

export function countActiveFilterItems(
  filters: ActiveDashboardFilters,
  crossFilter?: CrossFilterState | null
): number {
  let count = 0;
  Object.values(filters.categoricalValues || {}).forEach((vals) => {
    if (vals && vals.length > 0) count += vals.length;
  });
  Object.values(filters.textFilters || {}).forEach((val) => {
    if (val && val.trim()) count += 1;
  });
  Object.values(filters.numericRanges || {}).forEach((r) => {
    if (r?.min?.trim() || r?.max?.trim()) count += 1;
  });
  if (filters.dateField && (filters.dateFrom || filters.dateTo)) {
    count += 1;
  }
  if (crossFilter) {
    count += 1;
  }
  return count;
}

interface SearchableMultiSelectProps {
  field: FilterOption;
  selectedValues: string[];
  onChange: (nextValues: string[]) => void;
}

function SearchableMultiSelect({ field, selectedValues, onChange }: SearchableMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const allOptions = useMemo(() => {
    const merged = new Set([...(field.distinctValues || []), ...selectedValues]);
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [field.distinctValues, selectedValues]);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter((v) => v.toLowerCase().includes(q));
  }, [allOptions, search]);

  const toggleValue = (value: string) => {
    if (selectedValues.includes(value)) {
      onChange(selectedValues.filter((v) => v !== value));
    } else {
      onChange([...selectedValues, value]);
    }
  };

  const summaryText =
    selectedValues.length === 0
      ? `All ${field.columnName}`
      : selectedValues.length === 1
      ? selectedValues[0]
      : `${selectedValues.length} selected`;

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1">
      <label className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        <span className="truncate">{field.columnName}</span>
        {selectedValues.length > 0 && (
          <span className="ml-1.5 rounded-full bg-indigo-500/20 px-1.5 py-0.5 text-[10px] text-indigo-300">
            {selectedValues.length}
          </span>
        )}
      </label>

      <button
        type="button"
        aria-label={field.columnName}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-9 w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-left text-xs transition ${
          selectedValues.length > 0
            ? 'border-indigo-500/50 bg-indigo-500/10 text-indigo-100'
            : 'border-slate-700/80 bg-slate-900/90 text-slate-200 hover:border-slate-600'
        }`}
      >
        <span className="truncate">{summaryText}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={`${field.columnName} options`}
          className="absolute left-0 top-full z-40 mt-1.5 w-64 rounded-xl border border-slate-700/90 bg-slate-950 p-2 shadow-2xl shadow-black/60"
        >
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${field.columnName}...`}
              aria-label={`Search ${field.columnName}`}
              className="w-full rounded-lg border border-slate-800 bg-slate-900 py-1.5 pl-8 pr-2 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="mb-1.5 flex items-center justify-between px-1 text-[11px]">
            <button
              type="button"
              onClick={() => onChange(filteredOptions)}
              className="font-medium text-indigo-400 hover:text-indigo-300"
            >
              Select {filteredOptions.length === allOptions.length ? 'all' : 'matching'}
            </button>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-slate-400 hover:text-slate-200"
            >
              Clear
            </button>
          </div>

          <div className="max-h-48 space-y-0.5 overflow-y-auto pr-1">
            {filteredOptions.length === 0 ? (
              <div className="px-2 py-3 text-center text-xs text-slate-500">
                No matching values
              </div>
            ) : (
              filteredOptions.map((val) => {
                const checked = selectedValues.includes(val);
                const availableInCascade = (field.distinctValues || []).includes(val);
                return (
                  <button
                    key={val}
                    type="button"
                    role="option"
                    aria-selected={checked}
                    onClick={() => toggleValue(val)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                      checked
                        ? 'bg-indigo-500/20 text-indigo-100'
                        : 'text-slate-300 hover:bg-slate-900'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? 'border-indigo-500 bg-indigo-500 text-white'
                            : 'border-slate-600 bg-slate-900'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                      <span className="truncate">{val}</span>
                    </span>
                    {!availableInCascade && checked && (
                      <span className="shrink-0 text-[10px] text-amber-400">0 rows</span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface DashboardFilterBarProps {
  filterFields: FilterOption[];
  appliedFilters: ActiveDashboardFilters;
  crossFilter?: CrossFilterState | null;
  loading?: boolean;
  variant?: 'sidebar' | 'toolbar';
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onApply: (next: ActiveDashboardFilters) => void;
  onReset: () => void;
  onDraftChange?: (draft: ActiveDashboardFilters) => void;
  onClearCrossFilter?: () => void;
}

export function DashboardFilterBar({
  filterFields,
  appliedFilters,
  crossFilter,
  loading = false,
  variant = 'sidebar',
  collapsed = false,
  onToggleCollapse,
  onApply,
  onReset,
  onDraftChange,
  onClearCrossFilter,
}: DashboardFilterBarProps) {
  const [draft, setDraft] = useState<ActiveDashboardFilters>(appliedFilters);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setDraft(appliedFilters);
  }, [appliedFilters]);

  const categoricalFields = useMemo(
    () =>
      filterFields.filter(
        (f) => (f.categorical || f.dataType === 'BOOLEAN') && f.distinctValues.length > 0
      ),
    [filterFields]
  );

  const textSearchFields = useMemo(
    () =>
      filterFields.filter(
        (f) =>
          f.dataType === 'TEXT' &&
          !f.categorical &&
          !f.numeric &&
          !f.dateCompatible
      ),
    [filterFields]
  );

  const numericFields = useMemo(
    () => filterFields.filter((f) => f.numeric),
    [filterFields]
  );

  const dateFields = useMemo(
    () => filterFields.filter((f) => f.dateCompatible),
    [filterFields]
  );

  const primaryCategorical = categoricalFields.slice(0, 4);
  const extraCategorical = categoricalFields.slice(4);

  const updateDraft = (updater: (prev: ActiveDashboardFilters) => ActiveDashboardFilters) => {
    setDraft((prev) => {
      const next = updater(prev);
      onDraftChange?.(next);
      return next;
    });
  };

  const handleDatePresetChange = (preset: DatePresetKey) => {
    const targetDateField = draft.dateField || dateFields[0]?.columnName || '';
    if (preset === 'all') {
      updateDraft((prev) => ({
        ...prev,
        dateField: targetDateField,
        datePreset: 'all',
        dateFrom: '',
        dateTo: '',
      }));
      return;
    }
    if (preset === 'custom') {
      const selectedMeta = dateFields.find((f) => f.columnName === targetDateField);
      updateDraft((prev) => ({
        ...prev,
        dateField: targetDateField,
        datePreset: 'custom',
        dateFrom: prev.dateFrom || selectedMeta?.minDate || '',
        dateTo: prev.dateTo || selectedMeta?.maxDate || '',
      }));
      return;
    }
    const { from, to } = computeDatePresetRange(preset);
    updateDraft((prev) => ({
      ...prev,
      dateField: targetDateField,
      datePreset: preset,
      dateFrom: from,
      dateTo: to,
    }));
  };

  const activeCount = countActiveFilterItems(appliedFilters, crossFilter);
  const draftCount = countActiveFilterItems(draft, crossFilter);
  const hasUnappliedChanges = JSON.stringify(draft) !== JSON.stringify(appliedFilters);
  const hasAdvancedControls =
    extraCategorical.length > 0 || textSearchFields.length > 0 || numericFields.length > 0;

  if (filterFields.length === 0) {
    return null;
  }

  const isSidebar = variant === 'sidebar';

  if (isSidebar && collapsed) {
    return (
      <aside
        aria-label="Dashboard Filters"
        className="surface flex w-full shrink-0 items-center justify-between gap-2 p-2 md:sticky md:top-[72px] md:w-12 md:flex-col md:self-start"
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand filters"
          title="Expand Filter Panel"
          className="flex items-center gap-2 rounded-lg p-2 text-indigo-300 hover:bg-[#1E2A52] hover:text-white transition"
        >
          <PanelLeftOpen className="h-4 w-4" />
          <span className="text-xs font-semibold md:hidden">Show Filters</span>
        </button>
        {activeCount > 0 && (
          <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[11px] font-semibold text-indigo-300 border border-indigo-500/30">
            {activeCount}
          </span>
        )}
      </aside>
    );
  }

  return (
    <section
      aria-label="Dashboard Filters"
      className={
        isSidebar
          ? 'surface w-full shrink-0 space-y-3 p-3 md:sticky md:top-[72px] md:max-h-[calc(100vh-88px)] md:w-[228px] md:self-start md:overflow-y-auto'
          : 'surface p-4'
      }
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#26335E] pb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
            <Filter className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-semibold text-white">Filter</h2>
              {activeCount > 0 && (
                <span className="rounded-full bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                  {activeCount}
                </span>
              )}
              {hasUnappliedChanges && (
                <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                  Pending
                </span>
              )}
            </div>
          </div>
        </div>

        {isSidebar && onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse filters"
            title="Collapse Filter Panel"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1E2A52] hover:text-white transition"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {hasAdvancedControls && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#26335E] bg-[#1A254B] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500/40"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {expanded ? 'Fewer Filters' : 'More Filters'}
              </button>
            )}
            {(activeCount > 0 || draftCount > 0) && (
              <button
                type="button"
                onClick={() => {
                  setDraft(EMPTY_FILTERS);
                  onReset();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#26335E] bg-[#0F162E] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-rose-500/40 hover:text-rose-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear All
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => onApply(draft)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {loading ? 'Filtering...' : 'Apply Filters'}
            </button>
          </div>
        )}
      </div>

      {/* Primary Multi-Select Categorical + Date Preset Controls */}
      <div
        className={
          isSidebar
            ? 'flex flex-col gap-3'
            : 'mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5'
        }
      >
        {primaryCategorical.map((field) => (
          <SearchableMultiSelect
            key={`${field.datasetId}-${field.columnName}`}
            field={field}
            selectedValues={draft.categoricalValues[field.columnName] || []}
            onChange={(nextValues) =>
              updateDraft((prev) => {
                const nextCat = { ...prev.categoricalValues };
                if (nextValues.length === 0) {
                  delete nextCat[field.columnName];
                } else {
                  nextCat[field.columnName] = nextValues;
                }
                return { ...prev, categoricalValues: nextCat };
              })
            }
          />
        ))}

        {dateFields.length > 0 && (
          <div className={isSidebar ? 'flex flex-col gap-1.5' : 'flex flex-col gap-1 sm:col-span-2 lg:col-span-2'}>
            <label className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Calendar className="h-3 w-3 text-indigo-400" />
              Date Range
            </label>
            <div className={isSidebar ? 'flex flex-col gap-1.5' : 'flex flex-wrap items-center gap-2'}>
              {dateFields.length > 1 && (
                <select
                  aria-label="Date column"
                  value={draft.dateField || dateFields[0].columnName}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      dateField: e.target.value,
                    }))
                  }
                  className="h-9 w-full min-w-0 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  {dateFields.map((df) => (
                    <option key={df.columnName} value={df.columnName}>
                      {df.columnName}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Date preset"
                value={draft.datePreset}
                onChange={(e) => handleDatePresetChange(e.target.value as DatePresetKey)}
                className="h-9 w-full min-w-0 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {(Object.keys(DATE_PRESET_LABELS) as DatePresetKey[]).map((key) => (
                  <option key={key} value={key}>
                    {DATE_PRESET_LABELS[key]}
                  </option>
                ))}
              </select>

              <div className={isSidebar ? 'grid grid-cols-1 gap-1.5' : 'flex items-center gap-2 flex-1'}>
                <input
                  type="date"
                  aria-label="Date from"
                  value={draft.dateFrom}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      dateField: prev.dateField || dateFields[0]?.columnName || '',
                      datePreset: 'custom',
                      dateFrom: e.target.value,
                    }))
                  }
                  className="h-9 w-full min-w-0 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 text-[11px] text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                {!isSidebar && <span className="text-xs text-slate-500">to</span>}
                <input
                  type="date"
                  aria-label="Date to"
                  value={draft.dateTo}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      dateField: prev.dateField || dateFields[0]?.columnName || '',
                      datePreset: 'custom',
                      dateTo: e.target.value,
                    }))
                  }
                  className="h-9 w-full min-w-0 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 text-[11px] text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Expanded Categorical + Text Search + Numeric Range Filters */}
      {expanded && hasAdvancedControls && (
        <div className="mt-4 space-y-3 border-t border-[#26335E] pt-3">
          {extraCategorical.length > 0 && (
            <div className={isSidebar ? 'flex flex-col gap-3' : 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
              {extraCategorical.map((field) => (
                <SearchableMultiSelect
                  key={`${field.datasetId}-${field.columnName}`}
                  field={field}
                  selectedValues={draft.categoricalValues[field.columnName] || []}
                  onChange={(nextValues) =>
                    updateDraft((prev) => {
                      const nextCat = { ...prev.categoricalValues };
                      if (nextValues.length === 0) {
                        delete nextCat[field.columnName];
                      } else {
                        nextCat[field.columnName] = nextValues;
                      }
                      return { ...prev, categoricalValues: nextCat };
                    })
                  }
                />
              ))}
            </div>
          )}

          {textSearchFields.length > 0 && (
            <div className={isSidebar ? 'flex flex-col gap-3' : 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
              {textSearchFields.slice(0, 4).map((field) => (
                <div key={`txt-${field.columnName}`} className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {field.columnName} contains
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      aria-label={`Search ${field.columnName} contains`}
                      value={draft.textFilters[field.columnName] || ''}
                      onChange={(e) =>
                        updateDraft((prev) => {
                          const nextTxt = { ...prev.textFilters };
                          if (!e.target.value) {
                            delete nextTxt[field.columnName];
                          } else {
                            nextTxt[field.columnName] = e.target.value;
                          }
                          return { ...prev, textFilters: nextTxt };
                        })
                      }
                      placeholder={`Filter ${field.columnName}...`}
                      className="h-9 w-full rounded-lg border border-slate-700/80 bg-slate-900/90 pl-8 pr-2.5 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {numericFields.length > 0 && (
            <div className={isSidebar ? 'flex flex-col gap-3' : 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
              {numericFields.slice(0, 4).map((field) => {
                const current = draft.numericRanges[field.columnName] || { min: '', max: '' };
                return (
                  <div key={`num-${field.columnName}`} className="flex flex-col gap-1">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {field.columnName} Range
                      {field.minValue != null && field.maxValue != null && (
                        <span className="ml-1 font-normal lowercase text-slate-500">
                          ({field.minValue}–{field.maxValue})
                        </span>
                      )}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        aria-label={`${field.columnName} min`}
                        placeholder="Min"
                        value={current.min}
                        onChange={(e) =>
                          updateDraft((prev) => {
                            const nextNum = { ...prev.numericRanges };
                            const nextEntry = {
                              min: e.target.value,
                              max: prev.numericRanges[field.columnName]?.max || '',
                            };
                            if (!nextEntry.min && !nextEntry.max) {
                              delete nextNum[field.columnName];
                            } else {
                              nextNum[field.columnName] = nextEntry;
                            }
                            return { ...prev, numericRanges: nextNum };
                          })
                        }
                        className="h-9 w-full rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                      />
                      <span className="text-xs text-slate-500">–</span>
                      <input
                        type="number"
                        aria-label={`${field.columnName} max`}
                        placeholder="Max"
                        value={current.max}
                        onChange={(e) =>
                          updateDraft((prev) => {
                            const nextNum = { ...prev.numericRanges };
                            const nextEntry = {
                              min: prev.numericRanges[field.columnName]?.min || '',
                              max: e.target.value,
                            };
                            if (!nextEntry.min && !nextEntry.max) {
                              delete nextNum[field.columnName];
                            } else {
                              nextNum[field.columnName] = nextEntry;
                            }
                            return { ...prev, numericRanges: nextNum };
                          })
                        }
                        className="h-9 w-full rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Active Removable Filter Chips */}
      {activeCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 pt-3">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Active:
          </span>

          {crossFilter && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/40 bg-violet-500/15 px-2.5 py-0.5 text-[11px] text-violet-200">
              <Sparkles className="h-3 w-3 text-violet-300" />
              <span>
                Chart Cross-Filter: <strong>{crossFilter.field} = {crossFilter.value}</strong>
              </span>
              {onClearCrossFilter && (
                <button
                  type="button"
                  aria-label="Remove chart cross-filter"
                  onClick={onClearCrossFilter}
                  className="ml-0.5 rounded-full p-0.5 text-violet-300 hover:bg-violet-500/30 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          )}

          {Object.entries(appliedFilters.categoricalValues || {}).flatMap(([col, values]) =>
            values.map((val) => (
              <span
                key={`cat-${col}-${val}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] text-indigo-200"
              >
                <span>
                  {col}: <strong>{val}</strong>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${col} ${val} filter`}
                  onClick={() => {
                    const nextCat = { ...appliedFilters.categoricalValues };
                    const remaining = (nextCat[col] || []).filter((v) => v !== val);
                    if (remaining.length === 0) {
                      delete nextCat[col];
                    } else {
                      nextCat[col] = remaining;
                    }
                    const nextFilters = { ...appliedFilters, categoricalValues: nextCat };
                    setDraft(nextFilters);
                    onDraftChange?.(nextFilters);
                    onApply(nextFilters);
                  }}
                  className="rounded-full p-0.5 text-indigo-300 hover:bg-indigo-500/30 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))
          )}

          {Object.entries(appliedFilters.textFilters || {}).map(([col, val]) => (
            <span
              key={`txt-${col}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] text-cyan-200"
            >
              <span>
                {col} contains <strong>"{val}"</strong>
              </span>
              <button
                type="button"
                aria-label={`Remove ${col} text filter`}
                onClick={() => {
                  const nextTxt = { ...appliedFilters.textFilters };
                  delete nextTxt[col];
                  const nextFilters = { ...appliedFilters, textFilters: nextTxt };
                  setDraft(nextFilters);
                  onDraftChange?.(nextFilters);
                  onApply(nextFilters);
                }}
                className="rounded-full p-0.5 text-cyan-300 hover:bg-cyan-500/30 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {Object.entries(appliedFilters.numericRanges || {}).map(([col, r]) => (
            <span
              key={`num-${col}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] text-emerald-200"
            >
              <span>
                {col}: <strong>{r.min || '−∞'} to {r.max || '+∞'}</strong>
              </span>
              <button
                type="button"
                aria-label={`Remove ${col} numeric filter`}
                onClick={() => {
                  const nextNum = { ...appliedFilters.numericRanges };
                  delete nextNum[col];
                  const nextFilters = { ...appliedFilters, numericRanges: nextNum };
                  setDraft(nextFilters);
                  onDraftChange?.(nextFilters);
                  onApply(nextFilters);
                }}
                className="rounded-full p-0.5 text-emerald-300 hover:bg-emerald-500/30 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {appliedFilters.dateField && (appliedFilters.dateFrom || appliedFilters.dateTo) && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] text-amber-200">
              <span>
                {appliedFilters.dateField}:{' '}
                <strong>
                  {appliedFilters.datePreset !== 'all' && appliedFilters.datePreset !== 'custom'
                    ? `${DATE_PRESET_LABELS[appliedFilters.datePreset]} (${appliedFilters.dateFrom || '...'} → ${appliedFilters.dateTo || '...'})`
                    : `${appliedFilters.dateFrom || '...'} → ${appliedFilters.dateTo || '...'}`}
                </strong>
              </span>
              <button
                type="button"
                aria-label="Remove date filter"
                onClick={() => {
                  const nextFilters: ActiveDashboardFilters = {
                    ...appliedFilters,
                    datePreset: 'all',
                    dateFrom: '',
                    dateTo: '',
                  };
                  setDraft(nextFilters);
                  onDraftChange?.(nextFilters);
                  onApply(nextFilters);
                }}
                className="rounded-full p-0.5 text-amber-300 hover:bg-amber-500/30 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Sidebar Bottom Actions */}
      {isSidebar && (
        <div className="border-t border-[#26335E] pt-3 space-y-2">
          {hasAdvancedControls && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#26335E] bg-[#1A254B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500/40"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {expanded ? 'Fewer Filters' : 'More Filters'}
            </button>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => onApply(draft)}
              className="flex-1 whitespace-nowrap rounded-lg bg-indigo-600 px-2.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
            >
              {loading ? 'Filtering...' : 'Apply Filters'}
            </button>
            {(activeCount > 0 || draftCount > 0) && (
              <button
                type="button"
                onClick={() => {
                  setDraft(EMPTY_FILTERS);
                  onReset();
                }}
                className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-[#26335E] bg-[#0F162E] px-2 py-2 text-xs font-medium text-slate-300 hover:border-rose-500/40 hover:text-rose-200"
              >
                <RotateCcw className="h-3 w-3" />
                Clear All
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
