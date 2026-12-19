import React, { useEffect, useMemo, useState } from 'react';
import { Play, Plus, Search, Sparkles, X } from 'lucide-react';
import { metricService } from '../../services/api';
import { extractApiError } from '../../lib/apiClient';
import type {
  AggregationType,
  Dataset,
  MetricDefinition,
  MetricResult,
  WidgetConfig,
  WidgetType,
} from '../../types';
import { WidgetChartRenderer } from '../charts/WidgetChartRenderer';

const AGGREGATIONS: AggregationType[] = ['SUM', 'COUNT', 'COUNT_DISTINCT', 'AVG', 'MIN', 'MAX'];
const VISUALIZATIONS: { value: WidgetType; label: string }[] = [
  { value: 'KPI', label: 'KPI Card' },
  { value: 'BAR', label: 'Bar Chart' },
  { value: 'HORIZONTAL_BAR', label: 'Horizontal Bar' },
  { value: 'LINE', label: 'Line Chart' },
  { value: 'AREA', label: 'Area Chart' },
  { value: 'PIE', label: 'Pie Chart' },
  { value: 'DONUT', label: 'Donut Chart' },
  { value: 'TABLE', label: 'Table' },
];

interface AddInsightModalProps {
  datasets: Dataset[];
  savedMetrics: MetricDefinition[];
  existingWidgets: WidgetConfig[];
  defaultDatasetId?: number;
  onAddExisting: (payload: {
    title: string;
    metricId: number;
    widgetType: WidgetType;
    width: number;
    height: number;
  }) => Promise<void>;
  onCreateAndAdd: (payload: {
    metricName: string;
    datasetId: number;
    aggregationType: AggregationType;
    metricField: string;
    groupByField: string | null;
    widgetTitle: string;
    widgetType: WidgetType;
    width: number;
    height: number;
  }) => Promise<void>;
  onClose: () => void;
}

function defaultSize(type: WidgetType): { width: number; height: number } {
  if (type === 'KPI') return { width: 3, height: 1 };
  if (type === 'DONUT' || type === 'PIE') return { width: 4, height: 2 };
  if (type === 'TABLE') return { width: 12, height: 2 };
  return { width: 6, height: 2 };
}

export function AddInsightModal({
  datasets,
  savedMetrics,
  existingWidgets,
  defaultDatasetId,
  onAddExisting,
  onCreateAndAdd,
  onClose,
}: AddInsightModalProps) {
  const [tab, setTab] = useState<'existing' | 'new'>(savedMetrics.length > 0 ? 'existing' : 'new');

  // Existing metric tab
  const [search, setSearch] = useState('');
  const [selectedMetricId, setSelectedMetricId] = useState<number | ''>(savedMetrics[0]?.id ?? '');
  const [existingTitle, setExistingTitle] = useState('');
  const [existingType, setExistingType] = useState<WidgetType>('BAR');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New metric tab
  const [datasetId, setDatasetId] = useState<number | ''>(defaultDatasetId ?? datasets[0]?.id ?? '');
  const [metricName, setMetricName] = useState('');
  const [aggregationType, setAggregationType] = useState<AggregationType>('SUM');
  const [metricField, setMetricField] = useState('');
  const [groupByField, setGroupByField] = useState('');
  const [newVizType, setNewVizType] = useState<WidgetType>('KPI');
  const [previewResult, setPreviewResult] = useState<MetricResult | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const usedMetricIds = useMemo(
    () => new Set(existingWidgets.map((w) => w.metricId)),
    [existingWidgets]
  );

  const filteredMetrics = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return savedMetrics;
    return savedMetrics.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.metricField.toLowerCase().includes(q) ||
        (m.groupByField || '').toLowerCase().includes(q) ||
        m.datasetName.toLowerCase().includes(q)
    );
  }, [savedMetrics, search]);

  const selectedSavedMetric = useMemo(
    () => savedMetrics.find((m) => m.id === Number(selectedMetricId)) ?? null,
    [savedMetrics, selectedMetricId]
  );

  useEffect(() => {
    if (!selectedSavedMetric) return;
    setExistingTitle(selectedSavedMetric.name);
    if (!selectedSavedMetric.groupByField) {
      setExistingType('KPI');
    } else {
      const ds = datasets.find((d) => d.id === selectedSavedMetric.datasetId);
      const groupCol = ds?.columns.find((c) => c.normalizedName === selectedSavedMetric.groupByField);
      if (groupCol?.dateCompatible) {
        setExistingType('LINE');
      } else if (selectedSavedMetric.aggregationType === 'COUNT') {
        setExistingType('DONUT');
      } else {
        setExistingType('BAR');
      }
    }
  }, [selectedSavedMetric, datasets]);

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

  useEffect(() => {
    if (validTargetFields.length > 0 && !validTargetFields.some((c) => c.normalizedName === metricField)) {
      setMetricField(validTargetFields[0].normalizedName);
    }
  }, [validTargetFields, metricField]);

  useEffect(() => {
    if (!groupByField) {
      setNewVizType('KPI');
      return;
    }
    const groupCol = selectedDataset?.columns.find((c) => c.normalizedName === groupByField);
    if (groupCol?.dateCompatible) {
      setNewVizType(aggregationType === 'COUNT' ? 'AREA' : 'LINE');
    } else if (aggregationType === 'COUNT') {
      setNewVizType('DONUT');
    } else {
      setNewVizType('BAR');
    }
  }, [groupByField, aggregationType, selectedDataset]);

  const handleAddExistingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSavedMetric) return;
    setError(null);
    setSubmitting(true);
    const size = defaultSize(existingType);
    try {
      await onAddExisting({
        title: existingTitle.trim() || selectedSavedMetric.name,
        metricId: selectedSavedMetric.id,
        widgetType: existingType,
        width: size.width,
        height: size.height,
      });
      onClose();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreviewNew = async () => {
    if (!selectedDataset || !metricField) return;
    setError(null);
    setPreviewing(true);
    try {
      const res = await metricService.preview({
        name: metricName.trim() || `${aggregationType} of ${metricField}`,
        datasetId: selectedDataset.id,
        metricField,
        aggregationType,
        groupByField: groupByField || null,
      });
      setPreviewResult(res);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setPreviewing(false);
    }
  };

  const handleCreateAndAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDataset || !metricField || metricName.trim().length < 2) {
      setError('Please enter a metric name (at least 2 characters).');
      return;
    }
    setError(null);
    setSubmitting(true);
    const size = defaultSize(newVizType);
    try {
      await onCreateAndAdd({
        metricName: metricName.trim(),
        datasetId: selectedDataset.id,
        aggregationType,
        metricField,
        groupByField: groupByField || null,
        widgetTitle: metricName.trim(),
        widgetType: newVizType,
        width: size.width,
        height: size.height,
      });
      onClose();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add Insight"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Add Insight to Dashboard</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add insight modal"
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-6 gap-4 text-sm">
          <button
            type="button"
            onClick={() => {
              setTab('existing');
              setError(null);
            }}
            className={`py-3 font-semibold border-b-2 transition-colors ${
              tab === 'existing'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Saved Metrics ({savedMetrics.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('new');
              setError(null);
            }}
            className={`py-3 font-semibold border-b-2 transition-colors ${
              tab === 'new'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            + Create New Metric
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div role="alert" className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-400">
              {error}
            </div>
          )}

          {tab === 'existing' ? (
            <form id="add-existing-form" onSubmit={handleAddExistingSubmit} className="space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search saved metrics..."
                  aria-label="Search saved metrics"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-800 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              {filteredMetrics.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  No matching saved metrics. Switch to &ldquo;+ Create New Metric&rdquo; to build one.
                </p>
              ) : (
                <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                  {filteredMetrics.map((m) => {
                    const alreadyAdded = usedMetricIds.has(m.id);
                    const isSelected = Number(selectedMetricId) === m.id;
                    return (
                      <button
                        type="button"
                        key={m.id}
                        onClick={() => setSelectedMetricId(m.id)}
                        className={`w-full text-left rounded-xl border p-3 transition-colors flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-blue-500 bg-blue-500/10'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{m.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {m.aggregationType}({m.metricField})
                            {m.groupByField ? ` grouped by ${m.groupByField}` : ''} · {m.datasetName}
                          </p>
                        </div>
                        {alreadyAdded && (
                          <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                            On Dashboard
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedSavedMetric && (
                <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label htmlFor="add-ex-title" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Widget Title
                    </label>
                    <input
                      id="add-ex-title"
                      required
                      minLength={2}
                      value={existingTitle}
                      onChange={(e) => setExistingTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-ex-type" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Visualization Type
                    </label>
                    <select
                      id="add-ex-type"
                      value={existingType}
                      onChange={(e) => setExistingType(e.target.value as WidgetType)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    >
                      {VISUALIZATIONS.map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </form>
          ) : (
            <form id="create-new-form" onSubmit={handleCreateAndAddSubmit} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-m-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Metric & Widget Name
                  </label>
                  <input
                    id="new-m-name"
                    required
                    minLength={2}
                    value={metricName}
                    onChange={(e) => setMetricName(e.target.value)}
                    placeholder="e.g. Average Attendance by Dept"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="new-m-ds" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Dataset
                  </label>
                  <select
                    id="new-m-ds"
                    value={datasetId}
                    onChange={(e) => {
                      setDatasetId(Number(e.target.value));
                      setGroupByField('');
                      setPreviewResult(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {datasets.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="new-m-agg" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Aggregation
                  </label>
                  <select
                    id="new-m-agg"
                    value={aggregationType}
                    onChange={(e) => setAggregationType(e.target.value as AggregationType)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-2.5 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {AGGREGATIONS.map((agg) => (
                      <option key={agg} value={agg}>
                        {agg}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-m-field" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Target Field
                  </label>
                  <select
                    id="new-m-field"
                    value={metricField}
                    onChange={(e) => setMetricField(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-2.5 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {validTargetFields.map((col) => (
                      <option key={col.id} value={col.normalizedName}>
                        {col.columnName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-m-group" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Group By
                  </label>
                  <select
                    id="new-m-group"
                    value={groupByField}
                    onChange={(e) => setGroupByField(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-2.5 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">None (KPI)</option>
                    {validGroupFields.map((col) => (
                      <option key={col.id} value={col.normalizedName}>
                        {col.columnName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-m-viz" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Visualization
                  </label>
                  <select
                    id="new-m-viz"
                    value={newVizType}
                    onChange={(e) => setNewVizType(e.target.value as WidgetType)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-2.5 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {VISUALIZATIONS.map((v) => (
                      <option key={v.value} value={v.value}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={handlePreviewNew}
                  disabled={previewing || !metricField}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800"
                >
                  <Play className="w-3.5 h-3.5 text-blue-500" />
                  {previewing ? 'Previewing...' : 'Preview Result'}
                </button>
              </div>

              {previewResult && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50 dark:bg-navy-900/60">
                  <WidgetChartRenderer widgetType={newVizType} result={previewResult} heightClass="h-44" />
                </div>
              )}
            </form>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm text-slate-700 dark:text-slate-300"
          >
            Cancel
          </button>
          {tab === 'existing' ? (
            <button
              type="submit"
              form="add-existing-form"
              disabled={submitting || !selectedSavedMetric}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {submitting ? 'Adding...' : 'Add to Dashboard'}
            </button>
          ) : (
            <button
              type="submit"
              form="create-new-form"
              disabled={submitting || !metricField || metricName.trim().length < 2}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {submitting ? 'Creating...' : 'Create & Add Widget'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
