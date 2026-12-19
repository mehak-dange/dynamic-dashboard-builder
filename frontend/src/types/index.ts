export type Role = 'USER' | 'ADMIN';
export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';
export type ColumnDataType = 'NUMERIC' | 'CATEGORICAL' | 'DATE' | 'BOOLEAN' | 'TEXT';
export type AggregationType = 'SUM' | 'COUNT' | 'COUNT_DISTINCT' | 'AVG' | 'MIN' | 'MAX';
export type FilterOperator = 'EQ' | 'NEQ' | 'IN' | 'GT' | 'GTE' | 'LT' | 'LTE' | 'CONTAINS';
export type WidgetType =
  | 'KPI'
  | 'BAR'
  | 'HORIZONTAL_BAR'
  | 'LINE'
  | 'AREA'
  | 'PIE'
  | 'DONUT'
  | 'TABLE';

export interface User {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresInSeconds: number;
  user: User;
}

export interface ProblemDetailError {
  title?: string;
  status?: number;
  detail?: string;
  errors?: Record<string, string>;
}

export interface Workspace {
  id: number;
  name: string;
  description: string | null;
  ownerId: number;
  ownerName: string;
  currentUserRole: WorkspaceRole;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  role: WorkspaceRole;
  joinedAt: string;
}

export interface DatasetColumn {
  id: number;
  columnName: string;
  normalizedName: string;
  columnIndex: number;
  dataType: ColumnDataType;
  nullable: boolean;
  numeric: boolean;
  categorical: boolean;
  dateCompatible: boolean;
}

export interface Dataset {
  id: number;
  name: string;
  description: string | null;
  originalFileName: string;
  fileSizeBytes: number;
  workspaceId: number;
  uploadedById: number;
  uploadedByName: string;
  rowCount: number;
  columnCount: number;
  columns: DatasetColumn[];
  lastRefreshedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface DatasetPreview {
  datasetId: number;
  datasetName: string;
  totalRows: number;
  page: number;
  size: number;
  totalPages: number;
  lastRefreshedAt: string;
  columns: DatasetColumn[];
  rows: Record<string, unknown>[];
}

export interface MetricSuggestion {
  suggestedName: string;
  description: string;
  aggregationType: AggregationType;
  metricField: string;
  groupByField: string | null;
  suggestedVisualization: WidgetType;
  reasoning: string;
}

export interface DatasetColumnSummary {
  columnName: string;
  normalizedName: string;
  dataType: ColumnDataType;
  nullable: boolean;
  numeric: boolean;
  categorical: boolean;
  dateCompatible: boolean;
  booleanCompatible: boolean;
}

export interface DatasetAnalysis {
  datasetId: number;
  datasetName: string;
  rowCount: number;
  columnCount: number;
  columnSummary: DatasetColumnSummary[];
  suggestedMetrics: MetricSuggestion[];
}

export interface SelectedMetric {
  name: string;
  description: string;
  metricField: string;
  aggregationType: AggregationType;
  groupByField: string | null;
  widgetType: WidgetType;
}

export interface GenerateDashboardRequest {
  dashboardName: string;
  dashboardDescription: string;
  datasetId: number;
  selectedMetrics: SelectedMetric[];
}

export interface GeneratedWidget {
  widgetId: number;
  title: string;
  widgetType: WidgetType;
  metricId: number;
  metricName: string;
  explanation: string;
}

export interface GenerateDashboardResponse {
  dashboardId: number;
  dashboardName: string;
  widgetsCreated: number;
  widgets: GeneratedWidget[];
}

export interface MetricFilter {
  field: string;
  operator: FilterOperator;
  value?: string;
  values?: string[];
}

export interface MetricDefinition {
  id: number;
  name: string;
  description: string | null;
  datasetId: number;
  datasetName: string;
  workspaceId: number;
  metricField: string;
  aggregationType: AggregationType;
  groupByField: string | null;
  filters: MetricFilter[];
  dateField: string | null;
  dateFrom: string | null;
  dateTo: string | null;
  createdByName: string;
  lastCalculatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MetricDataPoint {
  label: string;
  value: number;
}

export interface MetricExplanation {
  metricName: string;
  datasetName: string;
  metricField: string;
  aggregationType: AggregationType;
  groupByField: string | null;
  appliedFilters: string[];
  dateRangeSummary: string;
  safeQuerySummary: string;
  lastCalculatedAt: string;
}

export interface MetricResult {
  metricId: number | null;
  metricName: string;
  totalOrSummaryValue: number;
  series: MetricDataPoint[];
  explanation: MetricExplanation;
  fromCache: boolean;
  executionTimeMs: number;
  calculatedAt: string;
}

export interface WidgetConfig {
  id: number;
  dashboardId: number;
  title: string;
  widgetType: WidgetType;
  metricId: number;
  metricName: string;
  datasetId: number;
  datasetName: string;
  configurationJson: string | null;
  posX: number;
  posY: number;
  width: number;
  height: number;
  lastRefreshedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Dashboard {
  id: number;
  name: string;
  description: string | null;
  workspaceId: number;
  createdByName: string;
  layoutConfig: string | null;
  widgetCount: number;
  widgets: WidgetConfig[];
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: number;
  workspaceId: number;
  actorId: number;
  actorName: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: number | null;
  description: string;
  createdAt: string;
}

export interface PagedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface WorkspaceOverview {
  totalWorkspaces: number;
  totalDatasets: number;
  totalDashboards: number;
  totalMetrics: number;
  latestDataRefresh: string | null;
  recentDashboards: Dashboard[];
  recentActivity: AuditLog[];
}

export interface FilterOption {
  datasetId: number;
  datasetName: string;
  columnName: string;
  normalizedName: string;
  dataType: ColumnDataType;
  numeric: boolean;
  categorical: boolean;
  dateCompatible: boolean;
  distinctValues: string[];
  minValue: number | null;
  maxValue: number | null;
  minDate: string | null;
  maxDate: string | null;
}

export interface DashboardFilterMetadata {
  dashboardId: number;
  filterFields: FilterOption[];
}

export interface MetricExecutionPayload {
  forceRefresh?: boolean;
  runtimeFilters?: MetricFilter[];
  dateField?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
}

export interface WidgetLayoutUpdate {
  widgetId: number;
  posX: number;
  posY: number;
  width: number;
  height: number;
}
