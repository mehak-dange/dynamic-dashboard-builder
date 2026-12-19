import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  Boxes,
  Clock,
  CircleDollarSign,
  Database,
  PackageCheck,
  Plus,
  ShoppingCart,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../../context/WorkspaceContext';
import { metricService, workspaceService } from '../../services/api';
import { extractApiError } from '../../lib/apiClient';
import type { MetricDefinition, MetricResult, WorkspaceOverview } from '../../types';
import { formatTimestamp, hasWorkspaceRole } from '../../utils/format';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/common/StateViews';

const CHART_COLORS = ['#8B5CF6', '#22D3EE', '#6366F1', '#F97316', '#10B981', '#EC4899'];

export function OverviewPage() {
  const { activeWorkspace } = useWorkspace();
  const [overview, setOverview] = useState<WorkspaceOverview | null>(null);
  const [metrics, setMetrics] = useState<MetricDefinition[]>([]);
  const [metricResults, setMetricResults] = useState<Record<number, MetricResult>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!activeWorkspace) {
      setOverview(null);
      setMetrics([]);
      setMetricResults({});
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [data, metricDefinitions] = await Promise.all([
        workspaceService.overview(activeWorkspace.id),
        metricService.listByWorkspace(activeWorkspace.id),
      ]);
      setOverview(data);
      setMetrics(metricDefinitions);

      const results = await Promise.allSettled(
        metricDefinitions.map((metric) => metricService.execute(metric.id, false))
      );
      const nextResults: Record<number, MetricResult> = {};
      metricDefinitions.forEach((metric, index) => {
        const result = results[index];
        if (result.status === 'fulfilled') nextResults[metric.id] = result.value;
      });
      setMetricResults(nextResults);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (!activeWorkspace) {
    return (
      <EmptyState
        icon={<Building2 className="w-6 h-6" />}
        title="Create your first workspace"
        description="Workspaces isolate datasets, reusable metrics, dashboards, and team permissions."
        action={
          <Link
            to="/app/workspaces"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="w-4 h-4" />
            Go to Workspaces
          </Link>
        }
      />
    );
  }

  const canEdit = hasWorkspaceRole(activeWorkspace.currentUserRole, 'EDITOR');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{activeWorkspace.name}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {activeWorkspace.description || 'Workspace analytics overview and recent activity.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <Link
                to="/app/datasets"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-navy-800"
              >
                <Database className="w-3.5 h-3.5" />
                Upload CSV
              </Link>
              <Link
                to="/app/metrics"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-navy-800"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                New Metric
              </Link>
              <Link
                to="/app/dashboards"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                <Plus className="w-3.5 h-3.5" />
                New Dashboard
              </Link>
            </>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadOverview} />}
      {loading && <LoadingSkeleton rows={3} />}

      {overview && !loading && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricStatCard
              label="Total Revenue"
              metric={findMetric(metrics, 'revenue', 'SUM')}
              result={metricResults}
              icon={<CircleDollarSign className="w-5 h-5" />}
              format="currency"
            />
            <MetricStatCard
              label="Total Orders"
              metric={findMetric(metrics, 'order_id', 'COUNT')}
              result={metricResults}
              icon={<ShoppingCart className="w-5 h-5" />}
            />
            <MetricStatCard
              label="Units Sold"
              metric={findMetric(metrics, 'quantity', 'SUM')}
              result={metricResults}
              icon={<PackageCheck className="w-5 h-5" />}
            />
            <MetricStatCard
              label="Average Revenue per Order"
              metric={findMetric(metrics, 'revenue', 'AVG')}
              result={metricResults}
              icon={<Boxes className="w-5 h-5" />}
              format="currency"
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
            <section className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Revenue trend</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Calculated from saved metric data</p>
                </div>
                <BarChart3 className="w-4 h-4 text-violet-500" />
              </div>
              <TrendChart metrics={metrics} results={metricResults} />
            </section>

            <section className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5">
              <div className="mb-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Revenue by region</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Grouped sales from the uploaded dataset</p>
              </div>
              <RegionChart metrics={metrics} results={metricResults} />
            </section>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 px-4 py-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Clock className="w-4 h-4 text-emerald-500" />
              <span>
                Latest Dataset Refresh:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {formatTimestamp(overview.latestDataRefresh)}
                </strong>
              </span>
            </div>
            <Link to="/app/audit" className="text-brand-600 font-medium hover:underline">
              View full audit log
            </Link>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Dashboards</h2>
                <Link to="/app/dashboards" className="text-xs text-brand-600 hover:underline inline-flex items-center gap-1">
                  All dashboards <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              {overview.recentDashboards.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No dashboards created yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.recentDashboards.map((dash) => (
                    <li key={dash.id} className="py-3 flex items-center justify-between">
                      <div>
                        <Link
                          to={`/app/dashboards/${dash.id}`}
                          className="text-sm font-medium text-slate-900 dark:text-white hover:text-brand-600"
                        >
                          {dash.name}
                        </Link>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {dash.widgetCount} widgets · Updated {formatTimestamp(dash.updatedAt)}
                        </p>
                      </div>
                      <Link
                        to={`/app/dashboards/${dash.id}`}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:hover:bg-navy-800"
                      >
                        Open
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-brand-500" />
                  Recent Activity
                </h2>
                <Link to="/app/audit" className="text-xs text-brand-600 hover:underline inline-flex items-center gap-1">
                  View all <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              {overview.recentActivity.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No activity recorded yet.</p>
              ) : (
                <ul className="space-y-3">
                  {overview.recentActivity.map((log) => (
                    <li key={log.id} className="text-xs border-l-2 border-brand-500 pl-3 py-0.5">
                      <p className="font-medium text-slate-800 dark:text-slate-200">{log.description}</p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {log.actorName} · {formatTimestamp(log.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function findMetric(
  metrics: MetricDefinition[],
  metricField: string,
  aggregationType: MetricDefinition['aggregationType']
) {
  return metrics.find(
    (metric) =>
      metric.metricField.toLowerCase() === metricField.toLowerCase() &&
      metric.aggregationType === aggregationType &&
      !metric.groupByField
  );
}

function MetricStatCard({
  label,
  metric,
  result,
  icon,
  format = 'number',
}: {
  label: string;
  metric: MetricDefinition | undefined;
  result: Record<number, MetricResult>;
  icon: ReactNode;
  format?: 'number' | 'currency';
}) {
  const value = metric ? result[metric.id]?.totalOrSummaryValue : undefined;
  const display =
    value === undefined
      ? '—'
      : format === 'currency'
        ? `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
        : value.toLocaleString('en-IN', { maximumFractionDigits: 2 });

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5">
      <div className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-violet-500 to-cyan-400" />
      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
        <span>{label}</span>
        <div className="h-10 w-10 rounded-xl bg-violet-500/10 text-violet-500 flex items-center justify-center">
          {icon}
        </div>
      </div>
      <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{display}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        {metric ? `Live from ${metric.datasetName}` : 'Saved metric not found'}
      </p>
    </div>
  );
}

function TrendChart({
  metrics,
  results,
}: {
  metrics: MetricDefinition[];
  results: Record<number, MetricResult>;
}) {
  const metric = metrics.find(
    (item) =>
      item.metricField.toLowerCase() === 'revenue' &&
      item.aggregationType === 'SUM' &&
      item.groupByField &&
      (item.groupByField.toLowerCase().includes('date') || item.dateField)
  );
  const data = metric ? results[metric.id]?.series : undefined;

  if (!metric || !data?.length) {
    return (
      <div className="h-64 flex items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-sm text-slate-500 dark:text-slate-400">
        Add a SUM(revenue) metric grouped by order_date to show the revenue trend.
      </div>
    );
  }

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#64748B" opacity={0.15} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
          <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
          <Tooltip
            formatter={(value) => [`₹${Number(value).toLocaleString('en-IN')}`, 'Revenue']}
            contentStyle={{ borderRadius: 12, border: '1px solid #334155', background: '#111827', color: '#F8FAFC' }}
          />
          <Bar dataKey="value" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function RegionChart({
  metrics,
  results,
}: {
  metrics: MetricDefinition[];
  results: Record<number, MetricResult>;
}) {
  const metric = metrics.find(
    (item) =>
      item.metricField.toLowerCase() === 'revenue' &&
      item.aggregationType === 'SUM' &&
      item.groupByField?.toLowerCase() === 'region'
  );
  const data = metric ? results[metric.id]?.series : undefined;

  if (!metric || !data?.length) {
    return (
      <div className="h-64 flex items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-sm text-slate-500 dark:text-slate-400">
        Add a SUM(revenue) metric grouped by region.
      </div>
    );
  }

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="label"
            cx="50%"
            cy="50%"
            innerRadius={58}
            outerRadius={88}
            paddingAngle={2}
          >
            {data.map((_, index) => (
              <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value) => [`₹${Number(value).toLocaleString('en-IN')}`, 'Revenue']}
            contentStyle={{ borderRadius: 12, border: '1px solid #334155', background: '#111827', color: '#F8FAFC' }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
