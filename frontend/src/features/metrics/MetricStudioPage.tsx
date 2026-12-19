import { useCallback, useEffect, useMemo, useState } from 'react';
import { Play, Plus, Save, ShieldCheck, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { datasetService, metricService } from '../../services/api';
import { extractApiError } from '../../lib/apiClient';
import type {
  AggregationType,
  Dataset,
  FilterOperator,
  MetricDefinition,
  MetricFilter,
  MetricResult,
} from '../../types';
import { formatNumber, formatTimestamp, hasWorkspaceRole } from '../../utils/format';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/common/StateViews';
import { WidgetChartRenderer } from '../../components/charts/WidgetChartRenderer';
import { ExplainNumbersModal } from '../../components/widgets/ExplainNumbersModal';

const AGGREGATIONS: AggregationType[] = ['SUM', 'COUNT', 'COUNT_DISTINCT', 'AVG', 'MIN', 'MAX'];
const OPERATORS: FilterOperator[] = ['EQ', 'NEQ', 'IN', 'GT', 'GTE', 'LT', 'LTE', 'CONTAINS'];

export function MetricStudioPage() {
  const { activeWorkspace } = useWorkspace();
  const { notify } = useToast();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [savedMetrics, setSavedMetrics] = useState<MetricDefinition[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Builder state
  const [metricName, setMetricName] = useState('');
  const [description, setDescription] = useState('');
  const [datasetId, setDatasetId] = useState<number | ''>('');
  const [aggregationType, setAggregationType] = useState<AggregationType>('SUM');
  const [metricField, setMetricField] = useState('');
  const [groupByField, setGroupByField] = useState('');
  const [filters, setFilters] = useState<MetricFilter[]>([]);
  const [dateField, setDateField] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [previewResult, setPreviewResult] = useState<MetricResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [explainOpen, setExplainOpen] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    if (!activeWorkspace) return;
    setLoading(true);
    setError(null);
    try {
      const [dsList, mList] = await Promise.all([
        datasetService.listByWorkspace(activeWorkspace.id),
        metricService.listByWorkspace(activeWorkspace.id),
      ]);
      setDatasets(dsList);
      setSavedMetrics(mList);
      if (dsList.length > 0) {
        setDatasetId((prev) => (prev && dsList.some((d) => d.id === prev) ? prev : dsList[0].id));
      } else {
        setDatasetId('');
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    setPreviewResult(null);
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const selectedDataset = useMemo(
    () => datasets.find((d) => d.id === Number(datasetId)) ?? null,
    [datasets, datasetId]
  );

  const validTargetFields = useMemo(() => {
    if (!selectedDataset) return [];
    return aggregationType === 'COUNT' || aggregationType === 'COUNT_DISTINCT'
      ? selectedDataset.columns
      : selectedDataset.columns.filter((c) => c.numeric);
  }, [selectedDataset, aggregationType]);

  const validGroupFields = useMemo(() => {
    if (!selectedDataset) return [];
    return selectedDataset.columns.filter((c) => c.categorical || c.dateCompatible);
  }, [selectedDataset]);

  const validDateFields = useMemo(() => {
    if (!selectedDataset) return [];
    return selectedDataset.columns.filter((c) => c.dateCompatible);
  }, [selectedDataset]);

  useEffect(() => {
    if (validTargetFields.length > 0 && !validTargetFields.some((c) => c.normalizedName === metricField)) {
      setMetricField(validTargetFields[0].normalizedName);
    } else if (validTargetFields.length === 0) {
      setMetricField('');
    }
  }, [validTargetFields, metricField]);

  const safePreviewSentence = useMemo(() => {
    if (!selectedDataset || !metricField) {
      return 'Select a dataset and valid column to build a verified query explanation.';
    }
    const filterText =
      filters.length > 0
        ? ` where ${filters.map((f) => `${f.field} ${f.operator} '${f.value}'`).join(' AND ')}`
        : '';
    const groupText = groupByField ? ` grouped by ${groupByField}` : '';
    const dateText =
      dateField && (dateFrom || dateTo)
        ? ` within ${dateField}${dateFrom ? ` from ${dateFrom}` : ''}${dateTo ? ` to ${dateTo}` : ''}`
        : '';
    return `Calculate ${aggregationType}(${metricField}) across dataset '${selectedDataset.name}'${groupText}${filterText}${dateText}`;
  }, [selectedDataset, metricField, aggregationType, groupByField, filters, dateField, dateFrom, dateTo]);

  const buildPayload = () => ({
    name: metricName.trim() || `${aggregationType} of ${metricField}`,
    description: description.trim() || undefined,
    datasetId: Number(datasetId),
    metricField,
    aggregationType,
    groupByField: groupByField || null,
    filters: filters.filter((f) => f.field && (f.value || '').trim()),
    dateField: dateField || null,
    dateFrom: dateField && dateFrom ? dateFrom : null,
    dateTo: dateField && dateTo ? dateTo : null,
  });

  const handlePreview = async () => {
    if (!selectedDataset || !metricField) return;
    setPreviewLoading(true);
    try {
      const res = await metricService.preview(buildPayload());
      setPreviewResult(res);
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSave = async () => {
    if (!selectedDataset || !metricField || !metricName.trim()) {
      notify('error', 'Please enter a metric name and select a valid field.');
      return;
    }
    setSaving(true);
    try {
      const saved = await metricService.create(buildPayload());
      notify('success', `Saved metric "${saved.name}".`);
      setMetricName('');
      setDescription('');
      await loadWorkspaceData();
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleExecuteSaved = async (metricId: number) => {
    setPreviewLoading(true);
    try {
      const res = await metricService.execute(metricId, false);
      setPreviewResult(res);
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDeleteMetric = async (metric: MetricDefinition) => {
    try {
      await metricService.remove(metric.id);
      await loadWorkspaceData();
      notify('success', `Deleted metric "${metric.name}".`);
    } catch (err) {
      notify('error', extractApiError(err));
    }
  };

  const addFilterRow = () => {
    if (!selectedDataset || selectedDataset.columns.length === 0) return;
    setFilters((prev) => [
      ...prev,
      { field: selectedDataset.columns[0].normalizedName, operator: 'EQ', value: '' },
    ]);
  };

  if (!activeWorkspace) {
    return (
      <EmptyState
        icon={<SlidersHorizontal className="w-6 h-6" />}
        title="Select a workspace"
        description="Choose a workspace in the sidebar to define reusable metrics."
      />
    );
  }

  const canEdit = hasWorkspaceRole(activeWorkspace.currentUserRole, 'EDITOR');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Metric Studio</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Define reusable aggregations with server-side column whitelisting and JPA Criteria execution.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadWorkspaceData} />}
      {loading && <LoadingSkeleton rows={3} />}

      {!loading && datasets.length === 0 && (
        <EmptyState
          icon={<SlidersHorizontal className="w-6 h-6" />}
          title="Upload a CSV dataset first"
          description="Metric Studio builds aggregations from your uploaded datasets."
        />
      )}

      {!loading && datasets.length > 0 && (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Guided Metric Builder */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Guided Metric Builder</h2>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="m-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Metric Name
                </label>
                <input
                  id="m-name"
                  value={metricName}
                  onChange={(e) => setMetricName(e.target.value)}
                  placeholder="e.g. Total Revenue by Region"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="m-dataset" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source Dataset
                </label>
                <select
                  id="m-dataset"
                  value={datasetId}
                  onChange={(e) => {
                    setDatasetId(Number(e.target.value));
                    setGroupByField('');
                    setDateField('');
                    setFilters([]);
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
                >
                  {datasets.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.rowCount} rows)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="m-agg" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Aggregation
                </label>
                <select
                  id="m-agg"
                  value={aggregationType}
                  onChange={(e) => setAggregationType(e.target.value as AggregationType)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
                >
                  {AGGREGATIONS.map((agg) => (
                    <option key={agg} value={agg}>
                      {agg}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="m-field" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Target Field
                </label>
                <select
                  id="m-field"
                  value={metricField}
                  onChange={(e) => setMetricField(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
                >
                  {validTargetFields.length === 0 ? (
                    <option value="">No numeric columns</option>
                  ) : (
                    validTargetFields.map((col) => (
                      <option key={col.id} value={col.normalizedName}>
                        {col.columnName} ({col.dataType})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="m-group" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Group By (Optional)
                </label>
                <select
                  id="m-group"
                  value={groupByField}
                  onChange={(e) => setGroupByField(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
                >
                  <option value="">None (KPI Total)</option>
                  {validGroupFields.map((col) => (
                    <option key={col.id} value={col.normalizedName}>
                      {col.columnName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional Date Range */}
            {validDateFields.length > 0 && (
              <div className="grid sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label htmlFor="m-date-col" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Date Field
                  </label>
                  <select
                    id="m-date-col"
                    value={dateField}
                    onChange={(e) => setDateField(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
                  >
                    <option value="">All dates</option>
                    {validDateFields.map((col) => (
                      <option key={col.id} value={col.normalizedName}>
                        {col.columnName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="m-date-from" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    From
                  </label>
                  <input
                    id="m-date-from"
                    type="date"
                    disabled={!dateField}
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm disabled:opacity-50"
                  />
                </div>
                <div>
                  <label htmlFor="m-date-to" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    To
                  </label>
                  <input
                    id="m-date-to"
                    type="date"
                    disabled={!dateField}
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm disabled:opacity-50"
                  />
                </div>
              </div>
            )}

            {/* Filters */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Row Filters</span>
                <button
                  type="button"
                  onClick={addFilterRow}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Filter
                </button>
              </div>
              {filters.map((flt, idx) => (
                <div key={idx} className="flex flex-wrap gap-2 items-center">
                  <select
                    value={flt.field}
                    onChange={(e) =>
                      setFilters((prev) => prev.map((item, i) => (i === idx ? { ...item, field: e.target.value } : item)))
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-2.5 py-1.5 text-xs"
                  >
                    {selectedDataset?.columns.map((c) => (
                      <option key={c.id} value={c.normalizedName}>
                        {c.columnName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={flt.operator}
                    onChange={(e) =>
                      setFilters((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, operator: e.target.value as FilterOperator } : item))
                      )
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-2.5 py-1.5 text-xs"
                  >
                    {OPERATORS.map((op) => (
                      <option key={op} value={op}>
                        {op}
                      </option>
                    ))}
                  </select>
                  <input
                    value={flt.value}
                    onChange={(e) =>
                      setFilters((prev) => prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)))
                    }
                    placeholder="Value"
                    className="flex-1 min-w-[100px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setFilters((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-xs text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            {/* Safe Query Preview */}
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/40 p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-300 mb-1">
                <ShieldCheck className="w-4 h-4" />
                Safe Query Preview (No Raw SQL)
              </div>
              <p className="text-slate-700 dark:text-slate-200">{safePreviewSentence}</p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handlePreview}
                disabled={previewLoading || !metricField}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-navy-800 disabled:opacity-50"
              >
                <Play className="w-4 h-4 text-brand-600" />
                {previewLoading ? 'Calculating...' : 'Preview Result'}
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving || !metricField || !metricName.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Metric'}
                </button>
              )}
            </div>
          </div>

          {/* Live Preview Output */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5 flex flex-col justify-between">
            {!previewResult ? (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400">
                <Sparkles className="w-8 h-8 text-indigo-400 mb-3" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Run a preview or click any saved metric below
                </p>
                <p className="text-xs mt-1 max-w-sm">
                  Results are calculated dynamically via JPA CriteriaBuilder and cached with Caffeine.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white">{previewResult.metricName}</h3>
                    <p className="text-xs text-slate-500">
                      Summary: <strong className="text-slate-800 dark:text-slate-200">{formatNumber(previewResult.totalOrSummaryValue)}</strong> ·{' '}
                      {previewResult.fromCache ? 'Caffeine Cache Hit' : 'Live Query'} ({previewResult.executionTimeMs} ms)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExplainOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Explain My Numbers
                  </button>
                </div>

                <WidgetChartRenderer
                  widgetType={previewResult.explanation.groupByField ? 'BAR' : 'KPI'}
                  result={previewResult}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Saved Metrics Library */}
      {savedMetrics.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Saved Workspace Metrics ({savedMetrics.length})
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedMetrics.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{m.name}</h3>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleDeleteMetric(m)}
                        aria-label={`Delete ${m.name}`}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {m.aggregationType}({m.metricField})
                    {m.groupByField ? ` by ${m.groupByField}` : ''} · {m.datasetName}
                  </p>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{m.lastCalculatedAt ? `Last run ${formatTimestamp(m.lastCalculatedAt)}` : 'Not run yet'}</span>
                  <button
                    type="button"
                    onClick={() => handleExecuteSaved(m.id)}
                    className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
                  >
                    <Play className="w-3 h-3" />
                    Execute
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {explainOpen && previewResult && (
        <ExplainNumbersModal
          title={previewResult.metricName}
          result={previewResult}
          onClose={() => setExplainOpen(false)}
        />
      )}
    </div>
  );
}
