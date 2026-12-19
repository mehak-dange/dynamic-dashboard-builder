import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
import { LandingPage } from './features/auth/LandingPage';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { OverviewPage } from './features/workspaces/OverviewPage';
import { WorkspacesPage } from './features/workspaces/WorkspacesPage';
import { DatasetsPage } from './features/datasets/DatasetsPage';
import { DatasetAnalysisPage } from './features/datasets/DatasetAnalysisPage';
import { MetricStudioPage } from './features/metrics/MetricStudioPage';
import { DashboardsGalleryPage } from './features/dashboards/DashboardsGalleryPage';
import { DashboardBuilderPage } from './features/dashboards/DashboardBuilderPage';
import { AuditLogPage } from './features/audit/AuditLogPage';
import { SettingsPage } from './features/settings/SettingsPage';

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <WorkspaceProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />

                <Route element={<ProtectedRoute />}>
                  <Route path="/app" element={<AppShell />}>
                    <Route index element={<OverviewPage />} />
                    <Route path="workspaces" element={<WorkspacesPage />} />
                    <Route path="datasets" element={<DatasetsPage />} />
                    <Route path="datasets/:id/analyze" element={<DatasetAnalysisPage />} />
                    <Route path="metrics" element={<MetricStudioPage />} />
                    <Route path="dashboards" element={<DashboardsGalleryPage />} />
                    <Route path="dashboards/:id" element={<DashboardBuilderPage />} />
                    <Route path="audit" element={<AuditLogPage />} />
                    <Route path="settings" element={<SettingsPage />} />
                  </Route>
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </WorkspaceProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
