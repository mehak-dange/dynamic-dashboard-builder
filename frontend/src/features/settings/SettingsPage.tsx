import { Moon, Shield, Sun, User as UserIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatTimestamp } from '../../utils/format';
import { RoleBadge } from '../../components/common/StateViews';

export function SettingsPage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { activeWorkspace } = useWorkspace();

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Profile & Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Account details, appearance preferences, and stateless JWT security notes.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-6 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <UserIcon className="w-4 h-4 text-brand-500" />
          User Profile
        </h2>
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-xs text-slate-500">Full Name</span>
            <p className="font-medium text-slate-900 dark:text-white">{user?.fullName}</p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Email</span>
            <p className="font-medium text-slate-900 dark:text-white">{user?.email}</p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Global Role</span>
            <p className="font-medium text-slate-900 dark:text-white">{user?.role}</p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Account Created</span>
            <p className="font-medium text-slate-900 dark:text-white">{formatTimestamp(user?.createdAt)}</p>
          </div>
        </div>
        {activeWorkspace && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm">
            <span className="text-slate-500">Role in {activeWorkspace.name}</span>
            <RoleBadge role={activeWorkspace.currentUserRole} />
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-6 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Interface Theme</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Switch between warm off-white light mode and deep midnight dark mode.
          </p>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-navy-800"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
        </button>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-6 space-y-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-500" />
          Authentication & Token Strategy
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          InsightForge stores your signed JWT access token in browser <code>sessionStorage</code> rather than persistent{' '}
          <code>localStorage</code> to reduce cross-tab persistence exposure, and clears it immediately on sign-out or
          401 responses. All workspace authorization and dataset column permissions are enforced server-side on every
          API call.
        </p>
      </section>
    </div>
  );
}
