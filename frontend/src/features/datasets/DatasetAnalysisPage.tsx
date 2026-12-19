import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart2,
  BarChart3,
  Check,
  CheckSquare,
  ChevronDown,
  CircleDot,
  CircleHelp,
  LayoutDashboard,
  Lightbulb,
  LoaderCircle,
  Pencil,
  PieChart as PieChartIcon,
  Search,
  Sparkles,
  Square,
  Table2,
  TrendingUp,
  Waves,
  X,
} from 'lucide-react';
import { ErrorBanner, LoadingSkeleton } from '../../components/common/StateViews';
import { useToast } from '../../context/ToastContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { extractApiError } from '../../lib/apiClient';
import { dashboardService, datasetService } from '../../services/api';
import type { DatasetAnalysis, MetricSuggestion, SelectedMetric, WidgetType } from '../../types';
import { hasWorkspaceRole } from '../../utils/format';

const visualizationOptions: WidgetType[] = [
  'KPI',
  'BAR',
  'HORIZONTAL_BAR',
  'LINE',
  'AREA',
  'PIE',
  'DONUT',
  'TABLE',
];

function visualizationIcon(type: WidgetType) {
  switch (type) {
    case 'KPI':
      return <Sparkles className="h-4 w-4" />;
    case 'LINE':
      return <TrendingUp className="h-4 w-4" />;
    case 'AREA':
      return <Waves className="h-4 w-4" />;
    case 'PIE':
      return <PieChartIcon className="h-4 w-4" />;
    case 'DONUT':
      return <CircleDot className="h-4 w-4" />;
    case 'HORIZONTAL_BAR':
      return <BarChart2 className="h-4 w-4" />;
    case 'TABLE':
      return <Table2 className="h-4 w-4" />;
    case 'BAR':
      return <BarChart3 className="h-4 w-4" />;
  }
}

export function DatasetAnalysisPage() {
  const { id } = useParams();
  const datasetId = Number(id);
  const navigate = useNavigate();
  const { activeWorkspace } = useWorkspace();
  const { notify } = useToast();
  const [analysis, setAnalysis] = useState<DatasetAnalysis | null>(null);
  const [suggestions, setSuggestions] = useState<MetricSuggestion[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [dashboardName, setDashboardName] = useState('');
  const [dashboardDescription, setDashboardDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const loadAnalysis = useCallback(async () => {
    if (!Number.isInteger(datasetId) || datasetId <= 0) {
      setError('The dataset ID is invalid.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await datasetService.analyze(datasetId);
      setAnalysis(result);
      setSuggestions(result.suggestedMetrics);
      setSelected(new Set(result.suggestedMetrics.map((_, index) => index)));
      setDashboardName(`${result.datasetName} Dashboard`);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [datasetId]);

  useEffect(() => {
    void loadAnalysis();
  }, [loadAnalysis]);

  const visibleSuggestions = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return suggestions.map((suggestion, index) => ({ suggestion, index }));
    return suggestions
      .map((suggestion, index) => ({ suggestion, index }))
      .filter(({ suggestion }) =>
        [
          suggestion.suggestedName,
          suggestion.description,
          suggestion.metricField,
          suggestion.groupByField,
          suggestion.reasoning,
          suggestion.suggestedVisualization,
        ].some((value) => value?.toLocaleLowerCase().includes(query))
      );
  }, [search, suggestions]);

  const canEdit = hasWorkspaceRole(activeWorkspace?.currentUserRole, 'EDITOR');

  const toggleSelected = (index: number) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected((previous) =>
      previous.size === suggestions.length
        ? new Set()
        : new Set(suggestions.map((_, index) => index))
    );
  };

  const updateSuggestion = (index: number, patch: Partial<MetricSuggestion>) => {
    setSuggestions((previous) =>
      previous.map((suggestion, suggestionIndex) =>
        suggestionIndex === index ? { ...suggestion, ...patch } : suggestion
      )
    );
  };

  const handleGenerate = async () => {
    if (!analysis || !canEdit || selected.size === 0 || !dashboardName.trim()) return;

    const selectedMetrics: SelectedMetric[] = Array.from(selected)
      .sort((a, b) => a - b)
      .map((index) => {
        const suggestion = suggestions[index];
        return {
          name: suggestion.suggestedName.trim(),
          description: suggestion.description,
          metricField: suggestion.metricField,
          aggregationType: suggestion.aggregationType,
          groupByField: suggestion.groupByField,
          widgetType: suggestion.suggestedVisualization,
        };
      });

    if (selectedMetrics.some((metric) => metric.name.length < 2)) {
      notify('error', 'Each selected metric needs a name with at least 2 characters.');
      return;
    }

    setGenerating(true);
    try {
      const result = await dashboardService.generate({
        dashboardName: dashboardName.trim(),
        dashboardDescription: dashboardDescription.trim(),
        datasetId: analysis.datasetId,
        selectedMetrics,
      });
      notify('success', `Created "${result.dashboardName}" with ${result.widgetsCreated} widgets.`);
      navigate(`/app/dashboards/${result.dashboardId}`);
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setGenerating(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error) return <ErrorBanner message={error} onRetry={() => void loadAnalysis()} />;
  if (!analysis) return null;

  const allSelected = suggestions.length > 0 && selected.size === suggestions.length;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('/app/datasets')}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700 dark:text-slate-300 dark:hover:text-indigo-300"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to datasets
      </button>

      <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-indigo-300">
            <Lightbulb className="h-4 w-4" />
            InsightForge analysis
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{analysis.datasetName}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Review the dataset structure and choose suggested metrics for your dashboard.
          </p>
        </div>
        <div className="flex gap-3 text-center">
          <div className="rounded-lg bg-slate-50 px-4 py-2 dark:bg-navy-800">
            <div className="text-lg font-bold text-slate-900 dark:text-white">{analysis.rowCount.toLocaleString()}</div>
            <div className="text-xs text-slate-500">Rows</div>
          </div>
          <div className="rounded-lg bg-slate-50 px-4 py-2 dark:bg-navy-800">
            <div className="text-lg font-bold text-slate-900 dark:text-white">{analysis.columnCount}</div>
            <div className="text-xs text-slate-500">Columns</div>
          </div>
        </div>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
        <div className="mb-4 flex items-center gap-2">
          <Table2 className="h-4 w-4 text-brand-600 dark:text-indigo-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Dataset columns</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {analysis.columnSummary.map((column) => (
            <div
              key={`${column.normalizedName}-${column.columnName}`}
              className="rounded-lg border border-slate-200 p-3 dark:border-slate-700"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{column.columnName}</p>
                  <p className="truncate text-xs text-slate-500">{column.normalizedName}</p>
                </div>
                <span className="shrink-0 rounded-md bg-brand-50 px-2 py-1 text-[10px] font-semibold text-brand-700 dark:bg-indigo-950 dark:text-indigo-300">
                  {column.dataType}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {column.numeric && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-navy-800 dark:text-slate-300">Numeric</span>}
                {column.categorical && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-navy-800 dark:text-slate-300">Categorical</span>}
                {column.dateCompatible && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-navy-800 dark:text-slate-300">Date</span>}
                {column.booleanCompatible && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-navy-800 dark:text-slate-300">Boolean</span>}
                {column.nullable && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-navy-800 dark:text-slate-300">Nullable</span>}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Suggested metrics</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {selected.size} of {suggestions.length} selected. Customize suggestions before generating.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search suggestions"
                aria-label="Search suggestions"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-navy-900 sm:w-56"
              />
            </label>
            <button
              type="button"
              onClick={toggleAll}
              disabled={suggestions.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-navy-800"
            >
              {allSelected ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
              {allSelected ? 'Deselect all' : 'Select all'}
            </button>
          </div>
        </div>

        {suggestions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
            <CircleHelp className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-2 font-medium text-slate-800 dark:text-white">No metric suggestions available</p>
            <p className="mt-1 text-sm text-slate-500">You can still inspect the detected columns and try another dataset.</p>
          </div>
        ) : visibleSuggestions.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-navy-900">
            No suggestions match “{search}”.
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {visibleSuggestions.map(({ suggestion, index }) => {
              const isSelected = selected.has(index);
              const isEditing = editing === index;
              return (
                <article
                  key={`${suggestion.metricField}-${suggestion.aggregationType}-${suggestion.groupByField ?? 'total'}-${index}`}
                  className={`rounded-xl border bg-white p-4 transition dark:bg-navy-900 ${
                    isSelected
                      ? 'border-brand-300 ring-1 ring-brand-100 dark:border-indigo-700 dark:ring-indigo-950'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleSelected(index)}
                      aria-label={`${isSelected ? 'Deselect' : 'Select'} ${suggestion.suggestedName}`}
                      aria-pressed={isSelected}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                        isSelected
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : 'border-slate-300 text-transparent dark:border-slate-600'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isEditing ? (
                          <input
                            value={suggestion.suggestedName}
                            onChange={(event) => updateSuggestion(index, { suggestedName: event.target.value })}
                            aria-label="Metric name"
                            className="min-w-40 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-semibold dark:border-slate-700 dark:bg-navy-800"
                          />
                        ) : (
                          <h3 className="font-semibold text-slate-900 dark:text-white">{suggestion.suggestedName}</h3>
                        )}
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 dark:bg-navy-800 dark:text-slate-300">
                          {visualizationIcon(suggestion.suggestedVisualization)}
                          {suggestion.suggestedVisualization}
                        </span>
                      </div>
                      {isEditing ? (
                        <textarea
                          value={suggestion.description}
                          onChange={(event) => updateSuggestion(index, { description: event.target.value })}
                          aria-label="Metric description"
                          rows={2}
                          className="mt-2 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-navy-800"
                        />
                      ) : (
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{suggestion.description}</p>
                      )}
                      <p className="mt-2 text-xs text-slate-500">
                        {suggestion.aggregationType} of <span className="font-medium">{suggestion.metricField}</span>
                        {suggestion.groupByField && <> grouped by <span className="font-medium">{suggestion.groupByField}</span></>}
                      </p>
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{suggestion.reasoning}</p>

                      {isEditing && (
                        <label className="mt-3 flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                          Visualization
                          <span className="relative">
                            <select
                              value={suggestion.suggestedVisualization}
                              onChange={(event) => updateSuggestion(index, { suggestedVisualization: event.target.value as WidgetType })}
                              className="appearance-none rounded-md border border-slate-300 bg-white py-1.5 pl-2 pr-7 text-xs dark:border-slate-700 dark:bg-navy-800"
                            >
                              {visualizationOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                          </span>
                        </label>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing(isEditing ? null : index)}
                      aria-label={isEditing ? 'Finish editing suggestion' : `Customize ${suggestion.suggestedName}`}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-700 dark:hover:bg-navy-800 dark:hover:text-indigo-300"
                    >
                      {isEditing ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
        <div className="mb-4 flex items-center gap-2">
          <LayoutDashboard className="h-4 w-4 text-brand-600 dark:text-indigo-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Dashboard details</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="generated-dashboard-name" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Dashboard name
            </label>
            <input
              id="generated-dashboard-name"
              value={dashboardName}
              onChange={(event) => setDashboardName(event.target.value)}
              maxLength={150}
              required
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-navy-800"
            />
          </div>
          <div>
            <label htmlFor="generated-dashboard-description" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Description
            </label>
            <input
              id="generated-dashboard-description"
              value={dashboardDescription}
              onChange={(event) => setDashboardDescription(event.target.value)}
              placeholder="Optional"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-navy-800"
            />
          </div>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          {!canEdit && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              You need Editor access to generate a dashboard in this workspace.
            </p>
          )}
          {canEdit && <span />}
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={generating || selected.size === 0 || dashboardName.trim().length < 2 || !canEdit}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {generating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {generating ? 'Generating dashboard…' : 'Generate My Dashboard'}
          </button>
        </div>
      </section>
    </div>
  );
}
