import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return <Navigate to="/app" replace />;
  }

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800/80 bg-navy-900/70 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-semibold text-white">
            <div className="h-8 w-8 rounded-lg bg-brand-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <span>InsightForge</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              Explainable Analytics Workspace
            </span>
            <h1 className="mt-5 text-4xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
              Turn CSV datasets into trustworthy dashboards without writing SQL.
            </h1>
            <p className="mt-5 text-base text-slate-300 leading-relaxed max-w-xl">
              InsightForge combines dynamic JPA Criteria aggregations, strict schema whitelisting, Caffeine caching,
              and <strong className="text-white">Explain My Numbers</strong> transparency so every KPI and chart
              can be verified in seconds.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-500 transition-colors shadow-lg shadow-indigo-950/50"
              >
                Create Free Workspace
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-navy-900 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-navy-800 transition-colors"
              >
                Sign In to Console
              </Link>
            </div>
          </div>

          {/* Product preview: no sample data or fabricated metric values */}
          <div className="rounded-2xl border border-slate-800 bg-navy-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-5">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Explainable Metric Pipeline
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
                Criteria API Safe
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4 mb-5">
              <div className="rounded-xl bg-navy-800/80 border border-slate-700/70 p-4">
                <p className="text-xs text-slate-400">Aggregation</p>
                <p className="mt-1 text-lg font-bold text-white">SUM / COUNT / AVG</p>
                <p className="mt-1 text-xs text-emerald-400">Validated against dataset schema</p>
              </div>
              <div className="rounded-xl bg-navy-800/80 border border-slate-700/70 p-4">
                <p className="text-xs text-slate-400">Execution</p>
                <p className="mt-1 text-lg font-bold text-white">JPA Criteria</p>
                <p className="mt-1 text-xs text-indigo-400">Cached and refreshable</p>
              </div>
            </div>
            <div className="rounded-xl bg-indigo-950/50 border border-indigo-800/60 p-4 text-xs text-slate-200 space-y-2">
              <p className="font-semibold text-indigo-300 uppercase tracking-wider">Safe Query Explanation</p>
              <p>
                Calculate SUM(revenue) across dataset &lsquo;Q1 Sales&rsquo; grouped by region where status EQ
                &lsquo;Completed&rsquo;.
              </p>
            </div>
          </div>
        </section>

        <section className="border-t border-slate-800/80 bg-navy-900/40 py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <FeatureCard
              icon={<Database className="w-5 h-5" />}
              title="CSV Schema Detection"
              description="Automatic column type inference for numeric, categorical, boolean, and date fields."
            />
            <FeatureCard
              icon={<BarChart3 className="w-5 h-5" />}
              title="Metric Studio"
              description="Build SUM, COUNT, AVG, MIN, and MAX metrics with validated filters and GROUP BY."
            />
            <FeatureCard
              icon={<Lock className="w-5 h-5" />}
              title="Workspace RBAC & Audit"
              description="JWT authentication with OWNER, ADMIN, EDITOR, and VIEWER roles plus full audit trails."
            />
            <FeatureCard
              icon={<FileSpreadsheet className="w-5 h-5" />}
              title="CSV & Excel Exports"
              description="Download live aggregated dashboard snapshots as clean CSV or formatted .xlsx workbooks."
            />
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        <div className="flex items-center justify-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          <span>InsightForge · Explainable analytics for shared workspaces</span>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-[#101827] p-5 shadow-card">
      <div className="h-10 w-10 rounded-lg bg-brand-600/20 text-indigo-400 flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{description}</p>
    </div>
  );
}
