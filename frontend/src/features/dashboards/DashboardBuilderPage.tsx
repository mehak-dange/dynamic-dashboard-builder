import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Database,
  Download,
  FileSpreadsheet,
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
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/common/StateViews';
import { ExplainNumbersModal } from '../../components/widgets/ExplainNumbersModal';
import {
  ActiveDashboardFilters,
  DashboardFilterBar,
  EMPTY_FILTERS,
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

  // Active runtime filters
  const [appliedFilters, setAppliedFilters] = useState<ActiveDashboardFilters>(EMPTY_FILTERS);

  // Modals
  const [addInsightOpen, setAddInsightOpen] = useState(false);
  const [editingWidget, setEditingWidget] = useState<WidgetConfig | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteWidget, setConfirmDeleteWidget] = useState<WidgetConfig | null>(null);
  const [deletingWidget, setDeletingWidget] = useState(false);

  // Drag & drop + explain + export
  const [draggedWidgetId, setDraggedWidgetId] = useState<number | null>(null);
  const [explainTarget, setExplainTarget] = useState<{ title: string; result: MetricResult } | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'excel' | null>(null);

  const buildExecutionPayload = useCallback(
    (filtersState: ActiveDashboardFilters, forceRefresh: boolean): MetricExecutionPayload => {
      const runtimeFilters = toRuntimeFilterList(filtersState);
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

  const fetchWidgetData = useCallback(
    async (
      widgetList: WidgetConfig[],
      filtersState: ActiveDashboardFilters,
      forceRefresh = false
    ) => {
      const payload = buildExecutionPayload(filtersState, forceRefresh);
      await Promise.all(
        widgetList.map(async (w) => {
          try {
            const result = await metricService.execute(w.metricId, payload);
            setWidgetResults((prev) => ({ ...prev, [w.id]: result }));
            setWidgetErrors((prev) => {
              const copy = { ...prev };
              delete copy[w.id];
              return copy;
            });
          } catch (err) {
            setWidgetErrors((prev) => ({ ...prev, [w.id]: extractApiError(err) }));
          }
        })
      );
    },
    [buildExecutionPayload]
  );

  const loadDashboard = useCallback(async () => {
    if (!dashboardId) return;
    setLoading(true);
    setError(null);
    try {
      const [dash, filterMeta] = await Promise.all([
        dashboardService.get(dashboardId),
        dashboardService.getFilters(dashboardId),
      ]);
      setDashboard(dash);
      setWidgets(dash.widgets);
      setTitleInput(dash.name);
      setDescInput(dash.description || '');
      setFilterFields(filterMeta.filterFields);

      const [mList, dsList] = await Promise.all([
        metricService.listByWorkspace(dash.workspaceId),
        datasetService.listByWorkspace(dash.workspaceId),
      ]);
      setMetrics(mList);
      setDatasets(dsList);

      await fetchWidgetData(dash.widgets, appliedFilters, false);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [dashboardId, fetchWidgetData, appliedFilters]);

  useEffect(() => {
    void loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboardId]);

  const handleApplyFilters = async (nextFilters: ActiveDashboardFilters) => {
    setAppliedFilters(nextFilters);
    setFiltering(true);
    try {
      await fetchWidgetData(widgets, nextFilters, false);
    } finally {
      setFiltering(false);
    }
  };

  const handleResetFilters = async () => {
    setAppliedFilters(EMPTY_FILTERS);
    setFiltering(true);
    try {
      await fetchWidgetData(widgets, EMPTY_FILTERS, false);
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

  const handleExport = async (format: 'csv' | 'excel') => {
    if (!dashboard) return;
    setExporting(format);
    try {
      await dashboardService.downloadExport(dashboard.id, format);
      notify('success', `Exported dashboard as ${format.toUpperCase()}.`);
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

  const canEdit = hasWorkspaceRole(activeWorkspace?.currentUserRole, 'EDITOR');

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) return <ErrorBanner message={error} onRetry={loadDashboard} />;
  if (!dashboard) return null;

  let kpiCounter = 0;

  return (
    <div className="space-y-5">
      {/* Premium Dashboard Toolbar */}
      <header className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <Link
              to="/app/dashboards"
              className="mt-1 rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-navy-800"
              aria-label="Back to dashboards"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0 flex-1">
              {canEdit && editLayoutMode ? (
                <input
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  aria-label="Dashboard title"
                  className="w-full text-2xl font-bold bg-transparent border-b border-blue-500 focus:outline-none text-slate-900 dark:text-white"
                />
              ) : (
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {dashboard.name}
                </h1>
              )}
              {canEdit && editLayoutMode ? (
                <input
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  placeholder="Add dashboard description..."
                  aria-label="Dashboard description"
                  className="w-full text-xs bg-transparent text-slate-500 dark:text-slate-400 focus:outline-none mt-1"
                />
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {dashboard.description || 'Interactive workspace analytics board'}
                </p>
              )}

              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                {primaryDatasetNames && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-navy-800 px-2 py-0.5 text-slate-700 dark:text-slate-300">
                    <Database className="w-3 h-3 text-blue-400" />
                    {primaryDatasetNames}
                  </span>
                )}
                {latestRefreshed && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-emerald-400" />
                    Refreshed {formatTimestamp(latestRefreshed)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => setAddInsightOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:from-blue-500 hover:to-indigo-500 shadow-md shadow-blue-950/30"
              >
                <Plus className="w-4 h-4" />
                + Add Insight
              </button>
            )}

            <button
              type="button"
              disabled={filtering}
              onClick={() => void fetchWidgetData(widgets, appliedFilters, true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${filtering ? 'animate-spin' : ''}`} />
              Refresh All
            </button>

            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting === 'csv' ? 'Exporting...' : 'CSV'}
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport('excel')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800"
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
                      ? 'border-purple-500 bg-purple-500/15 text-purple-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800'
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

      {/* Real Interactive Dashboard Filter Toolbar */}
      <DashboardFilterBar
        filterFields={filterFields}
        applied={appliedFilters}
        loading={filtering}
        onApply={handleApplyFilters}
        onReset={handleResetFilters}
      />

      {/* Responsive Analytics Grid */}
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
      ) : (
        <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 ${filtering ? 'opacity-75 transition-opacity' : ''}`}>
          {widgets.map((widget) => {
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
          })}
        </div>
      )}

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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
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
