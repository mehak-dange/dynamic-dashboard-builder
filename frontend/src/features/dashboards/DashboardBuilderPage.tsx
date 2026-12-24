import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  Download,
  FileDown,
  FileSpreadsheet,
  Filter,
  LayoutGrid,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { dashboardService, datasetService, metricService } from '../../services/api';
import { extractApiError } from '../../lib/apiClient';
import type {
  AggregationType,
  Dashboard,
  Dataset,
  FilterOption,
  MetricDefinition,
  MetricExecutionPayload,
  MetricResult,
  WidgetConfig,
  WidgetType,
} from '../../types';
import { formatTimestamp, hasWorkspaceRole } from '../../utils/format';
import { buildGlobalDashboardSections } from '../../utils/dashboardLayoutEngine';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/common/StateViews';
import { ExplainNumbersModal } from '../../components/widgets/ExplainNumbersModal';
import {
  ActiveDashboardFilters,
  CrossFilterState,
  DashboardFilterBar,
  EMPTY_FILTERS,
  countActiveFilterItems,
  sanitizeFiltersForFields,
  toRuntimeFilterList,
} from '../../components/widgets/DashboardFilterBar';
import { WidgetCard } from '../../components/widgets/WidgetCard';
import { EditWidgetModal } from '../../components/widgets/EditWidgetModal';
import { AddInsightModal } from '../../components/widgets/AddInsightModal';

export function DashboardBuilderPage() {
  const { id } = useParams();
  const dashboardId = Number(id);
  const { activeWorkspace } = useWorkspace();
  const { notify } = useToast();

  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [widgets, setWidgets] = useState<WidgetConfig[]>([]);
  const [metrics, setMetrics] = useState<MetricDefinition[]>([]);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [filterFields, setFilterFields] = useState<FilterOption[]>([]);

  const [widgetResults, setWidgetResults] = useState<Record<number, MetricResult>>({});
  const [widgetErrors, setWidgetErrors] = useState<Record<number, string>>({});

  const [loading, setLoading] = useState(true);
  const [filtering, setFiltering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Dashboard metadata & layout mode
  const [titleInput, setTitleInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [editLayoutMode, setEditLayoutMode] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);
  const [detailedExpanded, setDetailedExpanded] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Active runtime filters + chart cross-filtering + monotonic request guard
  const [appliedFilters, setAppliedFilters] = useState<ActiveDashboardFilters>(EMPTY_FILTERS);
  const [crossFilter, setCrossFilter] = useState<CrossFilterState | null>(null);
  const requestSeqRef = useRef(0);

  // Modals
  const [addInsightOpen, setAddInsightOpen] = useState(false);
  const [editingWidget, setEditingWidget] = useState<WidgetConfig | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteWidget, setConfirmDeleteWidget] = useState<WidgetConfig | null>(null);
  const [deletingWidget, setDeletingWidget] = useState(false);

  // Drag & drop + explain + export
  const [draggedWidgetId, setDraggedWidgetId] = useState<number | null>(null);
  const [explainTarget, setExplainTarget] = useState<{ title: string; result: MetricResult } | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'excel' | 'pdf' | null>(null);

  const buildExecutionPayload = useCallback(
    (
      filtersState: ActiveDashboardFilters,
      forceRefresh: boolean,
      activeCrossFilter: CrossFilterState | null = null
    ): MetricExecutionPayload => {
      const runtimeFilters = toRuntimeFilterList(filtersState, activeCrossFilter);
      const hasDate = Boolean(filtersState.dateField && (filtersState.dateFrom || filtersState.dateTo));
      return {
        forceRefresh,
        runtimeFilters,
        dateField: hasDate ? filtersState.dateField : null,
        dateFrom: hasDate && filtersState.dateFrom ? filtersState.dateFrom : null,
        dateTo: hasDate && filtersState.dateTo ? filtersState.dateTo : null,
      };
    },
    []
  );

  const refreshCascadingFilters = useCallback(
    async (
      dashId: number,
      filtersState: ActiveDashboardFilters,
      activeCrossFilter: CrossFilterState | null = null
    ) => {
      if (typeof dashboardService.getCascadingFilters !== 'function') return;
      try {
        const payload = buildExecutionPayload(filtersState, false, activeCrossFilter);
        const meta = await dashboardService.getCascadingFilters(dashId, payload);
        if (meta && Array.isArray(meta.filterFields)) {
          setFilterFields(meta.filterFields);
        }
      } catch {
        // Non-fatal: keep existing filter options visible if cascading lookup fails
      }
    },
    [buildExecutionPayload]
  );

  const persistFiltersToSession = useCallback(
    (dashId: number, filtersState: ActiveDashboardFilters) => {
      try {
        sessionStorage.setItem(
          `insightforge_dash_filters_${dashId}`,
          JSON.stringify(filtersState)
        );
      } catch {
        // Ignore storage quota errors
      }
    },
    []
  );

  const fetchWidgetData = useCallback(
    async (
      widgetList: WidgetConfig[],
      filtersState: ActiveDashboardFilters,
      forceRefresh = false,
      activeCrossFilter: CrossFilterState | null = crossFilter
    ) => {
      const seq = ++requestSeqRef.current;
      const basePayload = buildExecutionPayload(filtersState, forceRefresh, null);
      const crossPayload = activeCrossFilter
        ? buildExecutionPayload(filtersState, forceRefresh, activeCrossFilter)
        : basePayload;

      await Promise.all(
        widgetList.map(async (w) => {
          const payload =
            activeCrossFilter && activeCrossFilter.sourceWidgetId !== w.id
              ? crossPayload
              : basePayload;
          try {
            const result = await metricService.execute(w.metricId, payload);
            if (seq !== requestSeqRef.current) return;
            setWidgetResults((prev) => ({ ...prev, [w.id]: result }));
            setWidgetErrors((prev) => {
              const copy = { ...prev };
              delete copy[w.id];
              return copy;
            });
          } catch (err) {
            if (seq !== requestSeqRef.current) return;
            setWidgetErrors((prev) => ({ ...prev, [w.id]: extractApiError(err) }));
          }
        })
      );
    },
    [buildExecutionPayload, crossFilter]
  );

  const loadDashboard = useCallback(async () => {
    if (!dashboardId) return;
    setLoading(true);
    setError(null);
    setCrossFilter(null);
    try {
      const [dash, filterMeta] = await Promise.all([
        dashboardService.get(dashboardId),
        dashboardService.getFilters(dashboardId),
      ]);
      setDashboard(dash);
      setWidgets(dash.widgets);
      setTitleInput(dash.name);
      setDescInput(dash.description || '');

      let initialFilters = sanitizeFiltersForFields(EMPTY_FILTERS, filterMeta.filterFields);
      try {
        const stored = sessionStorage.getItem(`insightforge_dash_filters_${dashboardId}`);
        if (stored) {
          const parsed = JSON.parse(stored) as ActiveDashboardFilters;
          initialFilters = sanitizeFiltersForFields(parsed, filterMeta.filterFields);
        }
      } catch {
        // Ignore malformed saved filters
      }
      setAppliedFilters(initialFilters);
      setFilterFields(filterMeta.filterFields);

      const [mList, dsList] = await Promise.all([
        metricService.listByWorkspace(dash.workspaceId),
        datasetService.listByWorkspace(dash.workspaceId),
      ]);
      setMetrics(mList);
      setDatasets(dsList);

      await fetchWidgetData(dash.widgets, initialFilters, false, null);
      if (toRuntimeFilterList(initialFilters).length > 0 || initialFilters.dateFrom || initialFilters.dateTo) {
        void refreshCascadingFilters(dash.id, initialFilters, null);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [dashboardId, fetchWidgetData, refreshCascadingFilters]);

  useEffect(() => {
    void loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboardId]);

  const handleApplyFilters = async (nextFilters: ActiveDashboardFilters) => {
    setAppliedFilters(nextFilters);
    if (dashboard) {
      persistFiltersToSession(dashboard.id, nextFilters);
    }
    setFiltering(true);
    try {
      await Promise.all([
        fetchWidgetData(widgets, nextFilters, false, crossFilter),
        dashboard ? refreshCascadingFilters(dashboard.id, nextFilters, crossFilter) : Promise.resolve(),
      ]);
    } finally {
      setFiltering(false);
    }
  };

  const handleResetFilters = async () => {
    const clean = sanitizeFiltersForFields(EMPTY_FILTERS, filterFields);
    setAppliedFilters(clean);
    setCrossFilter(null);
    if (dashboard) {
      try {
        sessionStorage.removeItem(`insightforge_dash_filters_${dashboard.id}`);
      } catch {
        // Ignore storage error
      }
    }
    setFiltering(true);
    try {
      await Promise.all([
        fetchWidgetData(widgets, clean, false, null),
        dashboard ? refreshCascadingFilters(dashboard.id, clean, null) : Promise.resolve(),
      ]);
    } finally {
      setFiltering(false);
    }
  };

  const handleCrossFilterSelect = async (widget: WidgetConfig, field: string, value: string) => {
    const isSame =
      crossFilter &&
      crossFilter.sourceWidgetId === widget.id &&
      crossFilter.field === field &&
      crossFilter.value === value;
    const nextCross: CrossFilterState | null = isSame
      ? null
      : {
          field,
          value,
          sourceWidgetId: widget.id,
          sourceWidgetTitle: widget.title,
        };
    setCrossFilter(nextCross);
    setFiltering(true);
    try {
      await Promise.all([
        fetchWidgetData(widgets, appliedFilters, false, nextCross),
        dashboard
          ? refreshCascadingFilters(dashboard.id, appliedFilters, nextCross)
          : Promise.resolve(),
      ]);
    } finally {
      setFiltering(false);
    }
  };

  const handleClearCrossFilter = async () => {
    setCrossFilter(null);
    setFiltering(true);
    try {
      await Promise.all([
        fetchWidgetData(widgets, appliedFilters, false, null),
        dashboard ? refreshCascadingFilters(dashboard.id, appliedFilters, null) : Promise.resolve(),
      ]);
    } finally {
      setFiltering(false);
    }
  };

  const handleSaveLayout = async () => {
    if (!dashboard) return;
    setSavingLayout(true);
    try {
      await dashboardService.update(dashboard.id, {
        name: titleInput.trim() || dashboard.name,
        description: descInput.trim() || undefined,
      });

      const updates = widgets.map((w, idx) => ({
        widgetId: w.id,
        posX: 0,
        posY: idx,
        width: w.width,
        height: w.height,
      }));
      if (updates.length > 0) {
        await dashboardService.saveLayout(dashboard.id, updates);
      }

      setEditLayoutMode(false);
      notify('success', 'Dashboard layout and configuration saved.');
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setSavingLayout(false);
    }
  };

  const handleEditWidgetSave = async (payload: {
    title: string;
    metricId: number;
    widgetType: WidgetType;
    groupByField: string | null;
    width: number;
    height: number;
  }) => {
    if (!editingWidget) return;
    setSavingEdit(true);
    try {
      const targetMetric = metrics.find((m) => m.id === payload.metricId);
      if (targetMetric && (targetMetric.groupByField ?? null) !== payload.groupByField) {
        const updatedMetric = await metricService.update(targetMetric.id, {
          name: targetMetric.name,
          description: targetMetric.description ?? undefined,
          datasetId: targetMetric.datasetId,
          metricField: targetMetric.metricField,
          aggregationType: targetMetric.aggregationType,
          groupByField: payload.groupByField,
          filters: targetMetric.filters,
          dateField: targetMetric.dateField,
          dateFrom: targetMetric.dateFrom,
          dateTo: targetMetric.dateTo,
        });
        setMetrics((prev) => prev.map((m) => (m.id === updatedMetric.id ? updatedMetric : m)));
      }

      const updatedWidget = await dashboardService.updateWidget(editingWidget.id, {
        title: payload.title,
        widgetType: payload.widgetType,
        metricId: payload.metricId,
        configurationJson: editingWidget.configurationJson,
        posX: editingWidget.posX,
        posY: editingWidget.posY,
        width: payload.width,
        height: payload.height,
      });

      setWidgets((prev) => prev.map((w) => (w.id === updatedWidget.id ? updatedWidget : w)));
      setEditingWidget(null);
      notify('success', `Updated widget "${updatedWidget.title}".`);
      await fetchWidgetData([updatedWidget], appliedFilters, true);
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickChangeViz = async (widget: WidgetConfig, nextType: WidgetType) => {
    try {
      const updated = await dashboardService.updateWidget(widget.id, {
        title: widget.title,
        widgetType: nextType,
        metricId: widget.metricId,
        configurationJson: widget.configurationJson,
        posX: widget.posX,
        posY: widget.posY,
        width: widget.width,
        height: widget.height,
      });
      setWidgets((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      notify('success', `Changed "${widget.title}" to ${nextType}.`);
    } catch (err) {
      notify('error', extractApiError(err));
    }
  };

  const handleAddExistingInsight = async (payload: {
    title: string;
    metricId: number;
    widgetType: WidgetType;
    width: number;
    height: number;
  }) => {
    if (!dashboard) return;
    const created = await dashboardService.addWidget(dashboard.id, {
      title: payload.title,
      widgetType: payload.widgetType,
      metricId: payload.metricId,
      posX: 0,
      posY: widgets.length,
      width: payload.width,
      height: payload.height,
    });
    setWidgets((prev) => [...prev, created]);
    const filterMeta = await dashboardService.getFilters(dashboard.id);
    setFilterFields(filterMeta.filterFields);
    notify('success', `Added "${created.title}" to dashboard.`);
    await fetchWidgetData([created], appliedFilters, false);
  };

  const handleCreateAndAddInsight = async (payload: {
    metricName: string;
    datasetId: number;
    aggregationType: AggregationType;
    metricField: string;
    groupByField: string | null;
    widgetTitle: string;
    widgetType: WidgetType;
    width: number;
    height: number;
  }) => {
    if (!dashboard) return;
    const savedMetric = await metricService.create({
      name: payload.metricName,
      datasetId: payload.datasetId,
      aggregationType: payload.aggregationType,
      metricField: payload.metricField,
      groupByField: payload.groupByField,
    });
    setMetrics((prev) => [savedMetric, ...prev]);

    const createdWidget = await dashboardService.addWidget(dashboard.id, {
      title: payload.widgetTitle,
      widgetType: payload.widgetType,
      metricId: savedMetric.id,
      posX: 0,
      posY: widgets.length,
      width: payload.width,
      height: payload.height,
    });
    setWidgets((prev) => [...prev, createdWidget]);
    const filterMeta = await dashboardService.getFilters(dashboard.id);
    setFilterFields(filterMeta.filterFields);
    notify('success', `Created metric and added "${createdWidget.title}".`);
    await fetchWidgetData([createdWidget], appliedFilters, false);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteWidget) return;
    setDeletingWidget(true);
    try {
      await dashboardService.removeWidget(confirmDeleteWidget.id);
      setWidgets((prev) => prev.filter((w) => w.id !== confirmDeleteWidget.id));
      notify('success', `Removed widget "${confirmDeleteWidget.title}". Saved metric was preserved.`);
      setConfirmDeleteWidget(null);
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setDeletingWidget(false);
    }
  };

  const handleDropOnWidget = (targetId: number) => {
    if (draggedWidgetId === null || draggedWidgetId === targetId) return;
    setWidgets((prev) => {
      const fromIdx = prev.findIndex((w) => w.id === draggedWidgetId);
      const toIdx = prev.findIndex((w) => w.id === targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const reordered = [...prev];
      const [moved] = reordered.splice(fromIdx, 1);
      reordered.splice(toIdx, 0, moved);
      return reordered;
    });
    setEditLayoutMode(true);
    setDraggedWidgetId(null);
  };

  const handleResizeWidget = (
    widgetId: number,
    patch: Partial<Pick<WidgetConfig, 'width' | 'height'>>
  ) => {
    setWidgets((prev) => prev.map((w) => (w.id === widgetId ? { ...w, ...patch } : w)));
  };

  const handleExport = async (format: 'csv' | 'excel' | 'pdf') => {
    if (!dashboard) return;
    setExporting(format);
    try {
      const exportPayload = buildExecutionPayload(appliedFilters, false, crossFilter);
      await dashboardService.downloadExport(dashboard.id, format, exportPayload);
      notify(
        'success',
        format === 'pdf'
          ? 'Downloaded complete dashboard PDF report.'
          : `Exported dashboard as ${format.toUpperCase()}.`
      );
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setExporting(null);
    }
  };

  const primaryDatasetNames = useMemo(() => {
    const set = new Set(widgets.map((w) => w.datasetName));
    return Array.from(set).join(', ');
  }, [widgets]);

  const latestRefreshed = useMemo(() => {
    const times = Object.values(widgetResults)
      .map((r) => r.calculatedAt)
      .filter(Boolean)
      .sort();
    return times.length > 0 ? times[times.length - 1] : dashboard?.updatedAt ?? null;
  }, [widgetResults, dashboard]);

  const sections = useMemo(
    () => buildGlobalDashboardSections(widgets, metrics),
    [widgets, metrics]
  );

  const activeFilterCount = useMemo(
    () => countActiveFilterItems(appliedFilters, crossFilter),
    [appliedFilters, crossFilter]
  );

  const canEdit = hasWorkspaceRole(activeWorkspace?.currentUserRole, 'EDITOR');

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) return <ErrorBanner message={error} onRetry={loadDashboard} />;
  if (!dashboard) return null;

  let kpiCounter = 0;

  const renderWidgetCard = (widget: WidgetConfig, overrideColSpan?: number, overrideStartCol?: number) => {
    const accentIdx = widget.widgetType === 'KPI' ? kpiCounter++ : 0;
    return (
      <WidgetCard
        key={widget.id}
        widget={widget}
        result={widgetResults[widget.id]}
        error={widgetErrors[widget.id]}
        canEdit={canEdit}
        editLayoutMode={editLayoutMode}
        accentIndex={accentIdx}
        overrideColSpan={overrideColSpan}
        overrideStartCol={overrideStartCol}
        selectedCrossFilterValue={
          crossFilter &&
          crossFilter.sourceWidgetId === widget.id &&
          crossFilter.field === widgetResults[widget.id]?.explanation.groupByField
            ? crossFilter.value
            : null
        }
        onCrossFilterSelect={(field, value) =>
          void handleCrossFilterSelect(widget, field, value)
        }
        onDragStart={() => setDraggedWidgetId(widget.id)}
        onDrop={() => handleDropOnWidget(widget.id)}
        onEdit={() => setEditingWidget(widget)}
        onChangeViz={(nextType) => void handleQuickChangeViz(widget, nextType)}
        onResize={(patch) => handleResizeWidget(widget.id, patch)}
        onRefresh={() => void fetchWidgetData([widget], appliedFilters, true)}
        onExplain={() => {
          const res = widgetResults[widget.id];
          if (res) setExplainTarget({ title: widget.title, result: res });
        }}
        onDelete={() => setConfirmDeleteWidget(widget)}
      />
    );
  };

  return (
    <div className="space-y-4">
      {/* Compact Full-Screen BI Header */}
      <header className="surface px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Link
              to="/app/dashboards"
              className="rounded-xl border border-slate-200 dark:border-white/10 p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-white/[0.04]"
              aria-label="Back to dashboards"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                {canEdit && editLayoutMode ? (
                  <input
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    aria-label="Dashboard title"
                    className="text-xl font-bold bg-transparent border-b border-blue-500 focus:outline-none text-slate-900 dark:text-white"
                  />
                ) : (
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                    {dashboard.name}
                  </h1>
                )}
                {primaryDatasetNames && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 text-[11px] text-slate-300">
                    <Database className="w-3 h-3 text-indigo-400" />
                    {primaryDatasetNames}
                  </span>
                )}
                {latestRefreshed && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="w-3 h-3 text-emerald-400" />
                    Refreshed {formatTimestamp(latestRefreshed)}
                  </span>
                )}
              </div>
              {canEdit && editLayoutMode ? (
                <input
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  placeholder="Add dashboard description..."
                  aria-label="Dashboard description"
                  className="w-full text-xs bg-transparent text-slate-500 dark:text-slate-400 focus:outline-none mt-0.5"
                />
              ) : (
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {dashboard.description || 'Real-time workspace analytics & explainable insights'}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {filterFields.length > 0 && (
              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-expanded={filtersOpen}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  filtersOpen || activeFilterCount > 0
                    ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.04]'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-indigo-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => setAddInsightOpen(true)}
                className="btn-primary !px-3.5 !py-2 !text-xs"
              >
                <Plus className="w-4 h-4" />
                + Add Insight
              </button>
            )}

            <button
              type="button"
              disabled={filtering}
              onClick={() => void fetchWidgetData(widgets, appliedFilters, true)}
              className="btn-secondary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${filtering ? 'animate-spin' : ''}`} />
              Refresh All
            </button>

            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport('pdf')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/50 bg-indigo-500/15 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-200 hover:bg-indigo-500/25 transition-colors disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {exporting === 'pdf' ? 'Generating PDF...' : 'Download Dashboard'}
            </button>

            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport('csv')}
              className="btn-secondary"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting === 'csv' ? 'Exporting...' : 'CSV'}
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport('excel')}
              className="btn-secondary"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
              {exporting === 'excel' ? 'Exporting...' : 'Excel'}
            </button>

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => setEditLayoutMode((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    editLayoutMode
                      ? 'border-violet-400/50 bg-violet-500/15 text-violet-200'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  {editLayoutMode ? 'Editing Layout' : 'Edit Layout'}
                </button>

                {editLayoutMode && (
                  <button
                    type="button"
                    disabled={savingLayout}
                    onClick={handleSaveLayout}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingLayout ? 'Saving...' : 'Save Layout'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      {/* Collapsible Top Filter Bar (preserves 100% full-width analytics canvas when closed) */}
      {(filtersOpen || activeFilterCount > 0) && (
        <DashboardFilterBar
          variant="toolbar"
          filterFields={filterFields}
          appliedFilters={appliedFilters}
          crossFilter={crossFilter}
          loading={filtering}
          onDraftChange={(draft) => {
            if (dashboard) {
              void refreshCascadingFilters(dashboard.id, draft, crossFilter);
            }
          }}
          onApply={handleApplyFilters}
          onReset={handleResetFilters}
          onClearCrossFilter={() => void handleClearCrossFilter()}
        />
      )}

      {/* Full-Width BI Analytics Canvas */}
      <div className="dash-canvas w-full min-w-0">

      {/* Global Executive Dashboard Hierarchy */}
      {widgets.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-6 h-6" />}
          title="No widgets on this dashboard yet"
          description="Click '+ Add Insight' above to pick an existing saved metric or create a new aggregation."
          action={
            canEdit ? (
              <button
                type="button"
                onClick={() => setAddInsightOpen(true)}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
              >
                + Add First Insight
              </button>
            ) : undefined
          }
        />
      ) : editLayoutMode ? (
        <section aria-label="Layout Editor Grid" className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-purple-500/30 bg-purple-500/10 px-4 py-2.5 text-xs text-purple-200">
            <span>
              <strong>Layout Edit Mode:</strong> Drag cards to reorder or adjust W (columns) and H (height), then click <strong>Save Layout</strong>.
            </span>
          </div>
          <div className={`dash-grid ${filtering ? 'opacity-75 transition-opacity' : ''}`}>
            {widgets.map((widget) => renderWidgetCard(widget))}
          </div>
        </section>
      ) : (
        <div className={`space-y-6 ${filtering ? 'opacity-75 transition-opacity' : ''}`}>
          {/* Section C: Executive KPI Summary */}
          {sections.executiveKpis.length > 0 && (
            <section aria-label="Executive KPI Summary" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="section-kicker">
                  Executive Summary
                </h2>
                <span className="text-[11px] text-slate-500">
                  {sections.executiveKpis.length} key metric{sections.executiveKpis.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className={sections.kpiGridClass}>
                {sections.executiveKpis.map((widget) => renderWidgetCard(widget, 0))}
              </div>
            </section>
          )}

          {/* Section D: Main Analytics */}
          {sections.mainAnalytics.length > 0 && (
            <section aria-label="Main Analytics" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="section-kicker">
                  Primary Analytics
                </h2>
                <span className="text-[11px] text-slate-500">
                  Click any bar, slice, or point to cross-filter
                </span>
              </div>
              <div className="dash-grid">
                {sections.mainAnalytics.map((item) =>
                  renderWidgetCard(item.widget, item.colSpan, item.startCol)
                )}
              </div>
            </section>
          )}

          {/* Section E: Detailed Insights (Collapsible) */}
          {sections.detailedInsights.length > 0 && (
            <section aria-label="Detailed Insights" className="space-y-3">
              <div className="flex items-center justify-between border-t border-slate-800/80 pt-4">
                <div className="flex items-center gap-2">
                  <h2 className="section-kicker">
                    Detailed Insights
                  </h2>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                    {sections.detailedInsights.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailedExpanded((v) => !v)}
                  aria-expanded={detailedExpanded}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  {detailedExpanded ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      Collapse
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      Expand ({sections.detailedInsights.length})
                    </>
                  )}
                </button>
              </div>
              {detailedExpanded && (
                <div className="dash-grid">
                  {sections.detailedInsights.map((item) =>
                    renderWidgetCard(item.widget, item.colSpan, item.startCol)
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}
      </div>

      {/* Add Insight Modal */}
      {addInsightOpen && (
        <AddInsightModal
          datasets={datasets}
          savedMetrics={metrics}
          existingWidgets={widgets}
          defaultDatasetId={widgets[0]?.datasetId ?? datasets[0]?.id}
          onAddExisting={handleAddExistingInsight}
          onCreateAndAdd={handleCreateAndAddInsight}
          onClose={() => setAddInsightOpen(false)}
        />
      )}

      {/* Edit Widget Modal */}
      {editingWidget && (
        <EditWidgetModal
          widget={editingWidget}
          metrics={metrics}
          datasets={datasets}
          saving={savingEdit}
          onSave={handleEditWidgetSave}
          onClose={() => setEditingWidget(null)}
        />
      )}

      {/* Remove Widget Confirmation Dialog */}
      {confirmDeleteWidget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070d]/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Remove Widget"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Remove &ldquo;{confirmDeleteWidget.title}&rdquo;?
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  This only removes the widget from this dashboard. Your saved metric (
                  <strong className="text-slate-700 dark:text-slate-200">{confirmDeleteWidget.metricName}</strong>) and
                  dataset remain safe.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteWidget(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingWidget}
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {deletingWidget ? 'Removing...' : 'Remove Widget'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explain My Numbers Modal */}
      {explainTarget && (
        <ExplainNumbersModal
          title={explainTarget.title}
          result={explainTarget.result}
          onClose={() => setExplainTarget(null)}
        />
      )}
    </div>
  );
}
