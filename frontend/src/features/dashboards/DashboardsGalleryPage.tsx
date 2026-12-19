import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart3, Plus, Search, Trash2 } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { dashboardService } from '../../services/api';
import { extractApiError } from '../../lib/apiClient';
import type { Dashboard } from '../../types';
import { formatTimestamp, hasWorkspaceRole } from '../../utils/format';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/common/StateViews';

export function DashboardsGalleryPage() {
  const { activeWorkspace } = useWorkspace();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const loadDashboards = useCallback(async () => {
    if (!activeWorkspace) {
      setDashboards([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setDashboards(await dashboardService.listByWorkspace(activeWorkspace.id));
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    void loadDashboards();
  }, [loadDashboards]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !name.trim()) return;
    setCreating(true);
    try {
      const created = await dashboardService.create({
        workspaceId: activeWorkspace.id,
        name: name.trim(),
        description: description.trim() || undefined,
      });
      setName('');
      setDescription('');
      notify('success', `Created dashboard "${created.name}".`);
      navigate(`/app/dashboards/${created.id}`);
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (dash: Dashboard) => {
    try {
      await dashboardService.remove(dash.id);
      await loadDashboards();
      notify('success', `Deleted dashboard "${dash.name}".`);
    } catch (err) {
      notify('error', extractApiError(err));
    }
  };

  if (!activeWorkspace) {
    return (
      <EmptyState
        icon={<BarChart3 className="w-6 h-6" />}
        title="Select a workspace"
        description="Choose or create a workspace to manage dashboards."
      />
    );
  }

  const canEdit = hasWorkspaceRole(activeWorkspace.currentUserRole, 'EDITOR');
  const filtered = dashboards.filter(
    (d) =>
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      (d.description || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Dashboard Gallery</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Create interactive analytics boards, customize widgets, and export live reports.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dashboards..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-900 pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      {canEdit && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-4 flex flex-wrap gap-3 items-end"
        >
          <div className="flex-1 min-w-[200px]">
            <label htmlFor="dash-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Dashboard Title
            </label>
            <input
              id="dash-name"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Executive Revenue Overview"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex-1 min-w-[220px]">
            <label htmlFor="dash-desc" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Description
            </label>
            <input
              id="dash-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional summary"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {creating ? 'Creating...' : 'Create Dashboard'}
          </button>
        </form>
      )}

      {error && <ErrorBanner message={error} onRetry={loadDashboards} />}
      {loading && <LoadingSkeleton rows={3} />}

      {!loading && filtered.length === 0 && (
        <EmptyState
          icon={<BarChart3 className="w-6 h-6" />}
          title="No dashboards found"
          description={search ? 'Try clearing your search filter.' : 'Create your first dashboard above to add charts and KPIs.'}
        />
      )}

      {!loading && filtered.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((dash) => (
            <div
              key={dash.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5 flex flex-col justify-between gap-4 hover:border-brand-500/60 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/app/dashboards/${dash.id}`}
                    className="text-base font-semibold text-slate-900 dark:text-white hover:text-brand-600"
                  >
                    {dash.name}
                  </Link>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleDelete(dash)}
                      aria-label={`Delete ${dash.name}`}
                      className="text-rose-500 hover:text-rose-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {dash.description || 'Interactive workspace dashboard'}
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  {dash.widgetCount} widgets · {formatTimestamp(dash.updatedAt)}
                </span>
                <Link
                  to={`/app/dashboards/${dash.id}`}
                  className="font-semibold text-brand-600 hover:underline"
                >
                  Open Builder
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
