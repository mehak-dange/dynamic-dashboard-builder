import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { Dataset, MetricDefinition, WidgetConfig, WidgetType } from '../../types';

const ALL_WIDGET_TYPES: { value: WidgetType; label: string }[] = [
  { value: 'KPI', label: 'KPI Card' },
  { value: 'BAR', label: 'Bar Chart' },
  { value: 'HORIZONTAL_BAR', label: 'Horizontal Bar Chart' },
  { value: 'LINE', label: 'Line Chart' },
  { value: 'AREA', label: 'Area Chart' },
  { value: 'PIE', label: 'Pie Chart' },
  { value: 'DONUT', label: 'Donut Chart' },
  { value: 'TABLE', label: 'Data Table' },
];

const WIDTH_OPTIONS = [
  { label: 'Quarter (3 cols)', value: 3 },
  { label: '1/3 Width (4 cols)', value: 4 },
  { label: '1/2 Width (6 cols)', value: 6 },
  { label: '2/3 Width (8 cols)', value: 8 },
  { label: 'Full Width (12 cols)', value: 12 },
];

const HEIGHT_OPTIONS = [
  { label: 'Compact', value: 1 },
  { label: 'Standard', value: 2 },
  { label: 'Tall', value: 3 },
];

interface EditWidgetModalProps {
  widget: WidgetConfig;
  metrics: MetricDefinition[];
  datasets: Dataset[];
  saving: boolean;
  onSave: (payload: {
    title: string;
    metricId: number;
    widgetType: WidgetType;
    groupByField: string | null;
    width: number;
    height: number;
  }) => Promise<void>;
  onClose: () => void;
}

export function EditWidgetModal({
  widget,
  metrics,
  datasets,
  saving,
  onSave,
  onClose,
}: EditWidgetModalProps) {
  const [title, setTitle] = useState(widget.title);
  const [metricId, setMetricId] = useState(widget.metricId);
  const [widgetType, setWidgetType] = useState<WidgetType>(widget.widgetType);
  const [width, setWidth] = useState(widget.width);
  const [height, setHeight] = useState(widget.height);

  const selectedMetric = useMemo(
    () => metrics.find((m) => m.id === metricId) ?? null,
    [metrics, metricId]
  );

  const [groupByField, setGroupByField] = useState<string>(selectedMetric?.groupByField ?? '');

  useEffect(() => {
    setGroupByField(selectedMetric?.groupByField ?? '');
  }, [selectedMetric]);

  const metricDataset = useMemo(
    () => datasets.find((d) => d.id === selectedMetric?.datasetId) ?? null,
    [datasets, selectedMetric]
  );

  const groupingOptions = useMemo(() => {
    if (!metricDataset) return [];
    return metricDataset.columns.filter((c) => c.categorical || c.dateCompatible);
  }, [metricDataset]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onSave({
      title: title.trim(),
      metricId,
      widgetType,
      groupByField: groupByField || null,
      width,
      height,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Widget"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Edit Widget</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit widget modal"
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label htmlFor="edit-w-title" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Widget Title
            </label>
            <input
              id="edit-w-title"
              required
              minLength={2}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="edit-w-metric" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Saved Metric
            </label>
            <select
              id="edit-w-metric"
              value={metricId}
              onChange={(e) => setMetricId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {metrics.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.aggregationType} of {m.metricField})
                </option>
              ))}
            </select>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-w-type" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Visualization Type
              </label>
              <select
                id="edit-w-type"
                value={widgetType}
                onChange={(e) => setWidgetType(e.target.value as WidgetType)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                {ALL_WIDGET_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-w-group" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Grouping Field
              </label>
              <select
                id="edit-w-group"
                value={groupByField}
                onChange={(e) => setGroupByField(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="">None (KPI Summary)</option>
                {groupingOptions.map((col) => (
                  <option key={col.id} value={col.normalizedName}>
                    {col.columnName} ({col.dataType})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-w-width" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Width
              </label>
              <select
                id="edit-w-width"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                {WIDTH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-w-height" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Height
              </label>
              <select
                id="edit-w-height"
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                {HEIGHT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm text-slate-700 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || title.trim().length < 2}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
