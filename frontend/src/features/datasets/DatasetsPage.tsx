import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Database, Eye, FileSpreadsheet, Lightbulb, Trash2, UploadCloud } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { datasetService } from '../../services/api';
import { extractApiError } from '../../lib/apiClient';
import type { Dataset, DatasetPreview } from '../../types';
import { formatBytes, formatTimestamp, hasWorkspaceRole } from '../../utils/format';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/common/StateViews';

export function DatasetsPage() {
  const { activeWorkspace } = useWorkspace();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);

  const [selectedPreview, setSelectedPreview] = useState<DatasetPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const loadDatasets = useCallback(async () => {
    if (!activeWorkspace) {
      setDatasets([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await datasetService.listByWorkspace(activeWorkspace.id);
      setDatasets(list);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useEffect(() => {
    setSelectedPreview(null);
    void loadDatasets();
  }, [loadDatasets]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !file || !name.trim()) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      const created = await datasetService.upload(
        activeWorkspace.id,
        name.trim(),
        description.trim(),
        file,
        setUploadProgress
      );
      setName('');
      setDescription('');
      setFile(null);
      await loadDatasets();
      notify('success', `Uploaded "${created.name}" (${created.rowCount} rows, ${created.columnCount} columns).`);
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setUploading(false);
    }
  };

  const handlePreview = async (datasetId: number, page = 0) => {
    setPreviewLoading(true);
    try {
      const data = await datasetService.preview(datasetId, page, 15);
      setSelectedPreview(data);
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDelete = async (dataset: Dataset) => {
    try {
      await datasetService.remove(dataset.id);
      if (selectedPreview?.datasetId === dataset.id) {
        setSelectedPreview(null);
      }
      await loadDatasets();
      notify('success', `Deleted dataset "${dataset.name}".`);
    } catch (err) {
      notify('error', extractApiError(err));
    }
  };

  if (!activeWorkspace) {
    return (
      <EmptyState
        icon={<Database className="w-6 h-6" />}
        title="Select a workspace first"
        description="Datasets belong to a workspace. Create or select one from the sidebar."
      />
    );
  }

  const canEdit = hasWorkspaceRole(activeWorkspace.currentUserRole, 'EDITOR');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Dataset Library</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Upload structured CSV files to auto-detect column schemas and power Metric Studio.
        </p>
      </div>

      {canEdit && (
        <form
          onSubmit={handleUpload}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <UploadCloud className="w-4 h-4 text-brand-500" />
            Upload CSV or Excel Dataset
          </h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ds-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Dataset Name
              </label>
              <input
                id="ds-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g. Q1 Regional Sales"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ds-desc" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Description
              </label>
              <input
                id="ds-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ds-file" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                CSV or Excel (.xlsx) File (max 10 MB)
              </label>
              <input
                id="ds-file"
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                required
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-700 hover:file:bg-brand-100"
              />
            </div>
          </div>

          {uploading && (
            <div className="w-full bg-slate-200 dark:bg-navy-800 rounded-full h-2 overflow-hidden">
              <div
                className="bg-brand-600 h-2 transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={uploading || !file || !name.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              <UploadCloud className="w-4 h-4" />
              {uploading ? `Uploading (${uploadProgress}%)...` : 'Upload & Detect Schema'}
            </button>
          </div>
        </form>
      )}

      {error && <ErrorBanner message={error} onRetry={loadDatasets} />}
      {loading && <LoadingSkeleton rows={3} />}

      {!loading && datasets.length === 0 && (
        <EmptyState
          icon={<FileSpreadsheet className="w-6 h-6" />}
          title="No datasets uploaded yet"
          description="Upload any structured CSV file with a header row to inspect columns and build metrics."
        />
      )}

      {!loading && datasets.length > 0 && (
        <div className="grid md:grid-cols-2 gap-4">
          {datasets.map((ds) => (
            <div
              key={ds.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white">{ds.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {ds.originalFileName} · {formatBytes(ds.fileSizeBytes)} · {ds.rowCount} rows · {ds.columnCount} columns
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => navigate(`/app/datasets/${ds.id}/analyze`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-brand-200 dark:border-brand-800 px-2.5 py-1.5 text-xs font-medium text-brand-700 dark:text-indigo-300 hover:bg-brand-50 dark:hover:bg-brand-950/40"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      Analyze
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePreview(ds.id, 0)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-navy-800"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Inspect
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleDelete(ds)}
                        aria-label={`Delete ${ds.name}`}
                        className="rounded-lg border border-rose-200 dark:border-rose-900 p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {ds.description && (
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{ds.description}</p>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {ds.columns.map((col) => (
                    <span
                      key={col.id}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-navy-800 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                    >
                      <span>{col.normalizedName}</span>
                      <span className="text-[10px] uppercase text-brand-600 dark:text-indigo-400">{col.dataType}</span>
                    </span>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-slate-400">
                Uploaded by {ds.uploadedByName} · Refreshed {formatTimestamp(ds.lastRefreshedAt)}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Dataset Schema & Preview Table */}
      {(previewLoading || selectedPreview) && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5 space-y-4">
          {previewLoading && <LoadingSkeleton rows={2} />}
          {selectedPreview && !previewLoading && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Preview: {selectedPreview.datasetName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Showing page {selectedPreview.page + 1} of {Math.max(1, selectedPreview.totalPages)} ({selectedPreview.totalRows} total rows)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/app/datasets/${selectedPreview.datasetId}/analyze`)}
                    className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    Analyze dataset
                  </button>
                  <button
                    type="button"
                    disabled={selectedPreview.page <= 0}
                    onClick={() => handlePreview(selectedPreview.datasetId, selectedPreview.page - 1)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={selectedPreview.page + 1 >= selectedPreview.totalPages}
                    onClick={() => handlePreview(selectedPreview.datasetId, selectedPreview.page + 1)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-navy-800 text-slate-600 dark:text-slate-300 uppercase">
                    <tr>
                      {selectedPreview.columns.map((col) => (
                        <th key={col.id} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          {col.columnName}{' '}
                          <span className="text-[10px] font-normal text-brand-600 dark:text-indigo-400">
                            ({col.dataType})
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {selectedPreview.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-navy-800/40">
                        {selectedPreview.columns.map((col) => {
                          const val = row[col.normalizedName];
                          return (
                            <td key={col.id} className="px-3 py-2 whitespace-nowrap text-slate-700 dark:text-slate-300">
                              {val === null || val === undefined ? (
                                <span className="text-slate-400 italic">null</span>
                              ) : (
                                String(val)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
