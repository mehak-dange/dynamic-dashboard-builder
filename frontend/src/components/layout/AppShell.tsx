import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Building2,
  ChevronRight,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useTheme } from '../../context/ThemeContext';
import { RoleBadge } from '../common/StateViews';

const NAV_ITEMS = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/workspaces', label: 'Workspaces', icon: Building2 },
  { to: '/app/datasets', label: 'Datasets', icon: Database },
  { to: '/app/metrics', label: 'Metric Studio', icon: SlidersHorizontal },
  { to: '/app/dashboards', label: 'Dashboards', icon: BarChart3 },
  { to: '/app/audit', label: 'Audit Trail', icon: Activity },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const { workspaces, activeWorkspace, setActiveWorkspaceId } = useWorkspace();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const currentTitle =
    NAV_ITEMS.find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)))
      ?.label || 'Workspace';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = (user?.fullName || 'IF')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <div className="min-h-screen flex bg-transparent text-slate-100">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#05070d]/70 backdrop-blur-[2px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-white/[0.06] bg-[#0B101A] text-slate-200 transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/[0.06] px-4">
          <Link to="/app" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 shadow-sm">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <span className="min-w-0">
              <span className="block text-sm font-semibold tracking-tight text-white">InsightForge</span>
              <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500">Analytics</span>
            </span>
          </Link>
          <button
            type="button"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-white/[0.06] p-3">
          <label htmlFor="workspace-switcher" className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Workspace
          </label>
          {workspaces.length === 0 ? (
            <Link
              to="/app/workspaces"
              className="block rounded-lg border border-dashed border-white/15 px-3 py-2 text-xs text-slate-300 hover:border-indigo-400/60 hover:text-white"
            >
              + Create your first workspace
            </Link>
          ) : (
            <select
              id="workspace-switcher"
              value={activeWorkspace?.id ?? ''}
              onChange={(e) => setActiveWorkspaceId(Number(e.target.value))}
              className="field !py-2 text-[13px]"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name} ({ws.currentUserRole})
                </option>
              ))}
            </select>
          )}
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2.5" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
                    isActive
                      ? 'bg-white/[0.07] text-white shadow-[inset_2px_0_0_#818cf8]'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-white/[0.06] p-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-[11px] font-semibold text-indigo-200 ring-1 ring-indigo-400/30">
              {initials || 'IF'}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">{user?.fullName}</p>
              <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="btn-secondary w-full"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-white/[0.06] bg-[#0C111C]/85 px-3 backdrop-blur-md sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="shrink-0 rounded-lg p-2 text-slate-300 hover:bg-white/5 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav className="flex min-w-0 items-center gap-1.5 overflow-hidden text-sm" aria-label="Breadcrumb">
              <span className="hidden shrink-0 text-slate-500 sm:inline">InsightForge</span>
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 sm:inline" />
              {activeWorkspace && (
                <>
                  <span className="hidden max-w-[180px] truncate text-slate-400 md:inline">
                    {activeWorkspace.name}
                  </span>
                  <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 md:inline" />
                </>
              )}
              <span className="truncate font-semibold text-white">{currentTitle}</span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {activeWorkspace && (
              <span className="hidden sm:inline-flex">
                <RoleBadge role={activeWorkspace.currentUserRole} />
              </span>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="shrink-0 rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/5"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1680px] flex-1 px-3 py-4 sm:px-5 sm:py-5 lg:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
