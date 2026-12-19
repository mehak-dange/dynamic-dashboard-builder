import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, BarChart3, Copy, Plus, Search, Trash2 } from 'lucide-react';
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
  const [confirmDelete, setConfirmDelete] = useState<Dashboard | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  const handleDuplicate = async (dash: Dashboard) => {
    try {
      const copy = await dashboardService.duplicate(dash.id);
      await loadDashboards();
      notify('success', `Duplicated "${dash.name}" as "${copy.name}".`);
    } catch (err) {
      notify('error', extractApiError(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await dashboardService.remove(confirmDelete.id);
      setConfirmDelete(null);
      await loadDashboards();
      notify('success', `Deleted dashboard "${confirmDelete.name}".`);
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setDeleting(false);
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
            Create interactive analytics boards, customize widgets, duplicate boards, and export live reports.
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
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(dash)}
                        title={`Duplicate ${dash.name}`}
                        aria-label={`Duplicate ${dash.name}`}
                        className="text-slate-400 hover:text-brand-500"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(dash)}
                        title={`Delete ${dash.name}`}
                        aria-label={`Delete ${dash.name}`}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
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

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Delete Dashboard"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Delete &ldquo;{confirmDelete.name}&rdquo;?
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  This permanently removes the dashboard and its widget layout. Your uploaded datasets and saved metrics
                  remain intact.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete Dashboard'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
