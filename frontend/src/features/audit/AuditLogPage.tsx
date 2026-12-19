import { useCallback, useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { workspaceService } from '../../services/api';
import { extractApiError } from '../../lib/apiClient';
import type { AuditLog, PagedResponse } from '../../types';
import { formatTimestamp } from '../../utils/format';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/common/StateViews';

export function AuditLogPage() {
  const { activeWorkspace } = useWorkspace();
  const [logsPage, setLogsPage] = useState<PagedResponse<AuditLog> | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    if (!activeWorkspace) {
      setLogsPage(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setLogsPage(await workspaceService.auditLogs(activeWorkspace.id, page, 15));
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, page]);

  useEffect(() => {
    setPage(0);
  }, [activeWorkspace?.id]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  if (!activeWorkspace) {
    return (
      <EmptyState
        icon={<Activity className="w-6 h-6" />}
        title="Select a workspace"
        description="Audit logs track workspace changes, uploads, metrics, dashboards, and exports."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Audit Trail</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Immutable log of configuration, dataset, membership, and export events in {activeWorkspace.name}.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadLogs} />}
      {loading && <LoadingSkeleton rows={4} />}

      {logsPage && !loading && logsPage.content.length === 0 && (
        <EmptyState
          icon={<Activity className="w-6 h-6" />}
          title="No audit events yet"
          description="Workspace actions will appear here automatically."
        />
      )}

      {logsPage && !loading && logsPage.content.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-navy-800 text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logsPage.content.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-navy-800/40">
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-xs font-mono text-indigo-700 dark:text-indigo-300">
                        {item.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-800 dark:text-slate-200">{item.description}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {item.actorName} ({item.actorEmail})
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatTimestamp(item.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-500">
            <span>
              Page {logsPage.page + 1} of {Math.max(1, logsPage.totalPages)} ({logsPage.totalElements} events)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={logsPage.page <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={logsPage.page + 1 >= logsPage.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
