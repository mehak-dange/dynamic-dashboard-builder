import { Clock, Database, Filter, Layers, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';
import type { MetricResult } from '../../types';
import { formatNumber, formatTimestamp } from '../../utils/format';

export function ExplainNumbersModal({
  title,
  result,
  onClose,
}: {
  title: string;
  result: MetricResult;
  onClose: () => void;
}) {
  const { explanation } = result;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Explain My Numbers"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-navy-900 text-white">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold">Explain My Numbers</h2>
              <p className="text-xs text-slate-400">{title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation"
            className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-sm">
          <div className="rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 mb-1.5">
              <ShieldCheck className="w-4 h-4" />
              Safe Query Explanation
            </div>
            <p className="text-slate-800 dark:text-slate-100 font-medium leading-relaxed">
              {explanation.safeQuerySummary}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InfoCell icon={<Database className="w-4 h-4" />} label="Source Dataset" value={explanation.datasetName} />
            <InfoCell
              icon={<Layers className="w-4 h-4" />}
              label="Calculation"
              value={`${explanation.aggregationType}(${explanation.metricField})`}
            />
            <InfoCell
              icon={<Layers className="w-4 h-4" />}
              label="Grouped By"
              value={explanation.groupByField || 'None (Overall Summary)'}
            />
            <InfoCell
              icon={<Clock className="w-4 h-4" />}
              label="Date Range"
              value={explanation.dateRangeSummary}
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Filter className="w-3.5 h-3.5" />
              Applied Filters
            </div>
            {explanation.appliedFilters.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400 text-xs">No row filters applied.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {explanation.appliedFilters.map((f, idx) => (
                  <span
                    key={idx}
                    className="rounded-md bg-slate-100 dark:bg-navy-800 px-2.5 py-1 text-xs font-mono text-slate-700 dark:text-slate-200"
                  >
                    {f}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <Zap className={`w-3.5 h-3.5 ${result.fromCache ? 'text-emerald-500' : 'text-indigo-500'}`} />
              <span>
                {result.fromCache ? 'Served from Caffeine cache' : 'Fresh database calculation'} ({result.executionTimeMs} ms)
              </span>
            </div>
            <div>
              Calculated: <span className="font-medium text-slate-700 dark:text-slate-200">{formatTimestamp(result.calculatedAt)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-navy-800/70 px-4 py-2.5">
            <span className="text-xs text-slate-500 dark:text-slate-400">Summary Result</span>
            <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {formatNumber(result.totalOrSummaryValue)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoCell({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-1 font-medium text-slate-900 dark:text-white truncate">{value}</p>
    </div>
  );
}
