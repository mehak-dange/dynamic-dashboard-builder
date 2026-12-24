import { apiClient } from '../lib/apiClient';
import type {
  AuthResponse,
  AuditLog,
  Dashboard,
  DashboardFilterMetadata,
  Dataset,
  DatasetAnalysis,
  DatasetPreview,
  FilterOption,
  GenerateDashboardRequest,
  GenerateDashboardResponse,
  MetricDefinition,
  MetricExecutionPayload,
  MetricFilter,
  MetricResult,
  PagedResponse,
  User,
  WidgetConfig,
  WidgetLayoutUpdate,
  WidgetType,
  Workspace,
  WorkspaceMember,
  WorkspaceOverview,
  WorkspaceRole,
  AggregationType,
} from '../types';

export const authService = {
  register: async (payload: { fullName: string; email: string; password: string }) =>
    (await apiClient.post<User>('/api/auth/register', payload)).data,

  login: async (payload: { email: string; password: string }) =>
    (await apiClient.post<AuthResponse>('/api/auth/login', payload)).data,

  me: async () => (await apiClient.get<User>('/api/auth/me')).data,
};

export const workspaceService = {
  list: async () => (await apiClient.get<Workspace[]>('/api/workspaces')).data,
  get: async (id: number) => (await apiClient.get<Workspace>(`/api/workspaces/${id}`)).data,
  overview: async (id: number) => (await apiClient.get<WorkspaceOverview>(`/api/workspaces/${id}/overview`)).data,
  create: async (payload: { name: string; description?: string }) =>
    (await apiClient.post<Workspace>('/api/workspaces', payload)).data,
  update: async (id: number, payload: { name: string; description?: string }) =>
    (await apiClient.put<Workspace>(`/api/workspaces/${id}`, payload)).data,
  remove: async (id: number) => {
    await apiClient.delete(`/api/workspaces/${id}`);
  },
  listMembers: async (id: number) =>
    (await apiClient.get<WorkspaceMember[]>(`/api/workspaces/${id}/members`)).data,
  addMember: async (id: number, payload: { email: string; role: WorkspaceRole }) =>
    (await apiClient.post<WorkspaceMember>(`/api/workspaces/${id}/members`, payload)).data,
  updateMemberRole: async (id: number, memberId: number, role: WorkspaceRole) =>
    (await apiClient.put<WorkspaceMember>(`/api/workspaces/${id}/members/${memberId}`, { role })).data,
  removeMember: async (id: number, memberId: number) => {
    await apiClient.delete(`/api/workspaces/${id}/members/${memberId}`);
  },
  auditLogs: async (id: number, page = 0, size = 20) =>
    (await apiClient.get<PagedResponse<AuditLog>>(`/api/workspaces/${id}/audit-logs`, { params: { page, size } })).data,
};

export const datasetService = {
  listByWorkspace: async (workspaceId: number) =>
    (await apiClient.get<Dataset[]>(`/api/workspaces/${workspaceId}/datasets`)).data,
  get: async (id: number) => (await apiClient.get<Dataset>(`/api/datasets/${id}`)).data,
  preview: async (id: number, page = 0, size = 25) =>
    (await apiClient.get<DatasetPreview>(`/api/datasets/${id}/preview`, { params: { page, size } })).data,
  analyze: async (id: number) =>
    (await apiClient.get<DatasetAnalysis>(`/api/datasets/${id}/analyze`)).data,
  filterOptions: async (id: number) =>
    (await apiClient.get<FilterOption[]>(`/api/datasets/${id}/filter-options`)).data,
  upload: async (
    workspaceId: number,
    name: string,
    description: string,
    file: File,
    onProgress?: (pct: number) => void
  ) => {
    const formData = new FormData();
    formData.append('workspaceId', String(workspaceId));
    formData.append('name', name);
    if (description) formData.append('description', description);
    formData.append('file', file);
    return (
      await apiClient.post<Dataset>('/api/datasets/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total && onProgress) {
            onProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      })
    ).data;
  },
  remove: async (id: number) => {
    await apiClient.delete(`/api/datasets/${id}`);
  },
};

export interface MetricPayload {
  name: string;
  description?: string;
  datasetId: number;
  metricField: string;
  aggregationType: AggregationType;
  groupByField?: string | null;
  filters?: MetricFilter[];
  dateField?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
}

export const metricService = {
  listByWorkspace: async (workspaceId: number) =>
    (await apiClient.get<MetricDefinition[]>(`/api/workspaces/${workspaceId}/metrics`)).data,
  listByDataset: async (datasetId: number) =>
    (await apiClient.get<MetricDefinition[]>(`/api/datasets/${datasetId}/metrics`)).data,
  create: async (payload: MetricPayload) =>
    (await apiClient.post<MetricDefinition>('/api/metrics', payload)).data,
  update: async (id: number, payload: MetricPayload) =>
    (await apiClient.put<MetricDefinition>(`/api/metrics/${id}`, payload)).data,
  remove: async (id: number) => {
    await apiClient.delete(`/api/metrics/${id}`);
  },
  preview: async (payload: MetricPayload) =>
    (await apiClient.post<MetricResult>('/api/metrics/preview', payload)).data,
  execute: async (id: number, forceRefreshOrPayload: boolean | MetricExecutionPayload = false) => {
    const payload: MetricExecutionPayload =
      typeof forceRefreshOrPayload === 'boolean'
        ? { forceRefresh: forceRefreshOrPayload }
        : forceRefreshOrPayload;
    return (
      await apiClient.post<MetricResult>(`/api/metrics/${id}/execute`, payload, {
        params: { forceRefresh: Boolean(payload.forceRefresh) },
      })
    ).data;
  },
};

export interface WidgetPayload {
  title: string;
  widgetType: WidgetType;
  metricId: number;
  configurationJson?: string | null;
  posX?: number;
  posY?: number;
  width?: number;
  height?: number;
}

export const dashboardService = {
  listByWorkspace: async (workspaceId: number) =>
    (await apiClient.get<Dashboard[]>(`/api/workspaces/${workspaceId}/dashboards`)).data,
  get: async (id: number) => (await apiClient.get<Dashboard>(`/api/dashboards/${id}`)).data,
  create: async (payload: { workspaceId: number; name: string; description?: string; layoutConfig?: string }) =>
    (await apiClient.post<Dashboard>('/api/dashboards', payload)).data,
  generate: async (payload: GenerateDashboardRequest) =>
    (await apiClient.post<GenerateDashboardResponse>('/api/dashboards/generate', payload)).data,
  update: async (id: number, payload: { name: string; description?: string; layoutConfig?: string }) =>
    (await apiClient.put<Dashboard>(`/api/dashboards/${id}`, payload)).data,
  getFilters: async (id: number) =>
    (await apiClient.get<DashboardFilterMetadata>(`/api/dashboards/${id}/filters`)).data,
  getCascadingFilters: async (id: number, payload: MetricExecutionPayload) =>
    (await apiClient.post<DashboardFilterMetadata>(`/api/dashboards/${id}/filters`, payload)).data,
  duplicate: async (id: number) =>
    (await apiClient.post<Dashboard>(`/api/dashboards/${id}/duplicate`)).data,
  saveLayout: async (id: number, updates: WidgetLayoutUpdate[]) =>
    (await apiClient.put<Dashboard>(`/api/dashboards/${id}/layout`, updates)).data,
  remove: async (id: number) => {
    await apiClient.delete(`/api/dashboards/${id}`);
  },
  addWidget: async (dashboardId: number, payload: WidgetPayload) =>
    (await apiClient.post<WidgetConfig>(`/api/dashboards/${dashboardId}/widgets`, payload)).data,
  updateWidget: async (widgetId: number, payload: WidgetPayload) =>
    (await apiClient.put<WidgetConfig>(`/api/widgets/${widgetId}`, payload)).data,
  removeWidget: async (widgetId: number) => {
    await apiClient.delete(`/api/widgets/${widgetId}`);
  },
  refreshWidget: async (widgetId: number, payload?: MetricExecutionPayload) =>
    (await apiClient.post<MetricResult>(`/api/widgets/${widgetId}/refresh`, payload ?? { forceRefresh: true })).data,
  downloadExport: async (dashboardId: number, format: 'csv' | 'excel' | 'pdf', filterPayload?: MetricExecutionPayload) => {
    const response = filterPayload
      ? await apiClient.post<Blob>(`/api/dashboards/${dashboardId}/export/${format}`, filterPayload, {
          responseType: 'blob',
        })
      : await apiClient.get<Blob>(`/api/dashboards/${dashboardId}/export/${format}`, {
          responseType: 'blob',
        });
    const disposition = response.headers['content-disposition'] as string | undefined;
    const match = disposition?.match(/filename="?([^"]+)"?/i);
    const ext = format === 'excel' ? 'xlsx' : format === 'pdf' ? 'pdf' : 'csv';
    const fallbackName = `dashboard-${dashboardId}.${ext}`;
    const filename = match?.[1] || fallbackName;
    const url = window.URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
