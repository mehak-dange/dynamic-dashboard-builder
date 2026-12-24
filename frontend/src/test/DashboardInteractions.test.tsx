import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DashboardBuilderPage } from '../features/dashboards/DashboardBuilderPage';
import { ToastProvider } from '../context/ToastContext';

const mockGetDashboard = vi.fn();
const mockGetFilters = vi.fn();
const mockGetCascadingFilters = vi.fn();
const mockDownloadExport = vi.fn();
const mockListMetrics = vi.fn();
const mockListDatasets = vi.fn();
const mockExecuteMetric = vi.fn();
const mockUpdateWidget = vi.fn();
const mockRemoveWidget = vi.fn();
const mockAddWidget = vi.fn();

vi.mock('../context/WorkspaceContext', () => ({
  useWorkspace: () => ({
    activeWorkspace: { id: 1, name: 'Academic Analytics', currentUserRole: 'OWNER' },
    workspaces: [{ id: 1, name: 'Academic Analytics', currentUserRole: 'OWNER' }],
    loading: false,
    setActiveWorkspaceId: vi.fn(),
    refreshWorkspaces: vi.fn(),
  }),
}));

vi.mock('../services/api', () => ({
  dashboardService: {
    get: (...args: unknown[]) => mockGetDashboard(...args),
    getFilters: (...args: unknown[]) => mockGetFilters(...args),
    getCascadingFilters: (...args: unknown[]) => mockGetCascadingFilters(...args),
    duplicate: vi.fn(),
    update: vi.fn(),
    saveLayout: vi.fn(),
    addWidget: (...args: unknown[]) => mockAddWidget(...args),
    updateWidget: (...args: unknown[]) => mockUpdateWidget(...args),
    removeWidget: (...args: unknown[]) => mockRemoveWidget(...args),
    refreshWidget: vi.fn(),
    downloadExport: (...args: unknown[]) => mockDownloadExport(...args),
  },
  metricService: {
    listByWorkspace: (...args: unknown[]) => mockListMetrics(...args),
    execute: (...args: unknown[]) => mockExecuteMetric(...args),
    update: vi.fn(),
    create: vi.fn(),
    preview: vi.fn(),
  },
  datasetService: {
    listByWorkspace: (...args: unknown[]) => mockListDatasets(...args),
  },
}));

const sampleDashboard = {
  id: 10,
  name: 'Student Performance Board',
  description: 'Department & attendance insights',
  workspaceId: 1,
  createdByName: 'Mikku',
  layoutConfig: '{}',
  widgetCount: 2,
  createdAt: '2026-12-10T10:00:00',
  updatedAt: '2026-12-10T10:00:00',
  widgets: [
    {
      id: 101,
      dashboardId: 10,
      title: 'Total Students',
      widgetType: 'KPI',
      metricId: 501,
      metricName: 'Total Students',
      datasetId: 20,
      datasetName: 'Student Performance',
      configurationJson: null,
      posX: 0,
      posY: 0,
      width: 3,
      height: 1,
      lastRefreshedAt: '2026-12-10T10:05:00',
      createdAt: '2026-12-10T10:00:00',
      updatedAt: '2026-12-10T10:00:00',
    },
    {
      id: 102,
      dashboardId: 10,
      title: 'Students by Learning Mode',
      widgetType: 'DONUT',
      metricId: 502,
      metricName: 'Students by Learning Mode',
      datasetId: 20,
      datasetName: 'Student Performance',
      configurationJson: null,
      posX: 3,
      posY: 0,
      width: 4,
      height: 2,
      lastRefreshedAt: '2026-12-10T10:05:00',
      createdAt: '2026-12-10T10:00:00',
      updatedAt: '2026-12-10T10:00:00',
    },
  ],
};

describe('DashboardBuilderPage interactive workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockGetDashboard.mockResolvedValue(sampleDashboard);
    const defaultFilterMeta = {
      dashboardId: 10,
      filterFields: [
        {
          datasetId: 20,
          datasetName: 'Student Performance',
          columnName: 'Department',
          normalizedName: 'department',
          dataType: 'CATEGORICAL',
          numeric: false,
          categorical: true,
          dateCompatible: false,
          distinctValues: ['CS', 'ECE'],
          minValue: null,
          maxValue: null,
          minDate: null,
          maxDate: null,
        },
        {
          datasetId: 20,
          datasetName: 'Student Performance',
          columnName: 'Enrollment Date',
          normalizedName: 'enrollment_date',
          dataType: 'DATE',
          numeric: false,
          categorical: false,
          dateCompatible: true,
          distinctValues: [],
          minValue: null,
          maxValue: null,
          minDate: '2026-01-01',
          maxDate: '2026-12-31',
        },
      ],
    };
    mockGetFilters.mockResolvedValue(defaultFilterMeta);
    mockGetCascadingFilters.mockResolvedValue(defaultFilterMeta);
    mockDownloadExport.mockResolvedValue(undefined);
    mockListMetrics.mockResolvedValue([
      {
        id: 501,
        name: 'Total Students',
        description: null,
        datasetId: 20,
        datasetName: 'Student Performance',
        workspaceId: 1,
        metricField: 'student_id',
        aggregationType: 'COUNT',
        groupByField: null,
        filters: [],
        dateField: null,
        dateFrom: null,
        dateTo: null,
        createdByName: 'Mikku',
        lastCalculatedAt: null,
        createdAt: '2026-12-10T10:00:00',
        updatedAt: '2026-12-10T10:00:00',
      },
      {
        id: 502,
        name: 'Students by Learning Mode',
        description: null,
        datasetId: 20,
        datasetName: 'Student Performance',
        workspaceId: 1,
        metricField: 'learning_mode',
        aggregationType: 'COUNT',
        groupByField: 'learning_mode',
        filters: [],
        dateField: null,
        dateFrom: null,
        dateTo: null,
        createdByName: 'Mikku',
        lastCalculatedAt: null,
        createdAt: '2026-12-10T10:00:00',
        updatedAt: '2026-12-10T10:00:00',
      },
      {
        id: 503,
        name: 'Average Attendance',
        description: null,
        datasetId: 20,
        datasetName: 'Student Performance',
        workspaceId: 1,
        metricField: 'attendance',
        aggregationType: 'AVG',
        groupByField: null,
        filters: [],
        dateField: null,
        dateFrom: null,
        dateTo: null,
        createdByName: 'Mikku',
        lastCalculatedAt: null,
        createdAt: '2026-12-10T10:00:00',
        updatedAt: '2026-12-10T10:00:00',
      },
    ]);
    mockListDatasets.mockResolvedValue([
      {
        id: 20,
        name: 'Student Performance',
        description: null,
        originalFileName: 'students.csv',
        fileSizeBytes: 512,
        workspaceId: 1,
        uploadedById: 1,
        uploadedByName: 'Mikku',
        rowCount: 120,
        columnCount: 3,
        columns: [
          {
            id: 1,
            columnName: 'Department',
            normalizedName: 'department',
            columnIndex: 0,
            dataType: 'CATEGORICAL',
            nullable: false,
            numeric: false,
            categorical: true,
            dateCompatible: false,
          },
          {
            id: 2,
            columnName: 'Learning Mode',
            normalizedName: 'learning_mode',
            columnIndex: 1,
            dataType: 'CATEGORICAL',
            nullable: false,
            numeric: false,
            categorical: true,
            dateCompatible: false,
          },
          {
            id: 3,
            columnName: 'Attendance',
            normalizedName: 'attendance',
            columnIndex: 2,
            dataType: 'NUMERIC',
            nullable: false,
            numeric: true,
            categorical: false,
            dateCompatible: false,
          },
        ],
        lastRefreshedAt: '2026-12-10T10:00:00',
        createdAt: '2026-12-10T10:00:00',
        updatedAt: '2026-12-10T10:00:00',
      },
    ]);

    mockExecuteMetric.mockImplementation(async (metricId: number, payload?: { runtimeFilters?: unknown[] }) => {
      const filtered = Boolean(payload?.runtimeFilters && payload.runtimeFilters.length > 0);
      return {
        metricId,
        metricName: metricId === 501 ? 'Total Students' : 'Students by Learning Mode',
        totalOrSummaryValue: metricId === 501 ? (filtered ? 45 : 120) : 120,
        series: [
          { label: 'Online', value: filtered ? 20 : 50 },
          { label: 'Hybrid', value: filtered ? 25 : 70 },
        ],
        explanation: {
          metricName: 'Total Students',
          datasetName: 'Student Performance',
          metricField: 'student_id',
          aggregationType: 'COUNT',
          groupByField: metricId === 502 ? 'learning_mode' : null,
          appliedFilters: filtered ? ["department EQ 'CS'"] : [],
          dateRangeSummary: 'All dates',
          safeQuerySummary: 'Calculate COUNT(student_id)',
          lastCalculatedAt: '2026-12-10T10:05:00',
        },
        fromCache: false,
        executionTimeMs: 4,
        calculatedAt: '2026-12-10T10:05:00',
      };
    });
  });

  function renderBuilder() {
    return render(
      <MemoryRouter initialEntries={['/app/dashboards/10']}>
        <ToastProvider>
          <Routes>
            <Route path="/app/dashboards/:id" element={<DashboardBuilderPage />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    );
  }

  it('applies multi-select filters, removes individual chips, and clears all filters', async () => {
    const user = userEvent.setup();
    renderBuilder();

    expect((await screen.findAllByText('120')).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /^filters$/i }));
    await user.click(screen.getByRole('button', { name: 'Department' }));
    await user.click(screen.getByRole('option', { name: 'CS' }));
    await user.click(screen.getByRole('option', { name: 'ECE' }));
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    expect(await screen.findByText('45')).toBeInTheDocument();
    expect(mockExecuteMetric).toHaveBeenCalledWith(
      501,
      expect.objectContaining({
        runtimeFilters: expect.arrayContaining([
          expect.objectContaining({ field: 'Department', operator: 'IN', values: ['CS', 'ECE'] }),
        ]),
      })
    );

    await user.click(screen.getByRole('button', { name: /remove department cs filter/i }));
    await waitFor(() => {
      expect(mockExecuteMetric).toHaveBeenCalledWith(
        501,
        expect.objectContaining({
          runtimeFilters: [expect.objectContaining({ field: 'Department', operator: 'EQ', value: 'ECE' })],
        })
      );
    });

    await user.click(screen.getByRole('button', { name: /clear all/i }));
    expect((await screen.findAllByText('120')).length).toBeGreaterThanOrEqual(1);
  });

  it('passes active date preset and categorical filters to Excel export', async () => {
    const user = userEvent.setup();
    renderBuilder();
    await screen.findAllByText('120');

    await user.click(screen.getByRole('button', { name: /^filters$/i }));
    await user.selectOptions(screen.getByLabelText('Date preset'), 'this_month');
    await user.click(screen.getByRole('button', { name: /apply filters/i }));
    await waitFor(() => {
      expect(mockExecuteMetric).toHaveBeenCalledWith(
        501,
        expect.objectContaining({
          dateField: 'Enrollment Date',
        })
      );
    });

    await user.click(screen.getByRole('button', { name: /^excel$/i }));
    await waitFor(() => {
      expect(mockDownloadExport).toHaveBeenCalledWith(
        10,
        'excel',
        expect.objectContaining({
          dateField: 'Enrollment Date',
          dateFrom: expect.any(String),
          dateTo: expect.any(String),
        })
      );
    });
  });

  it('edits a widget via the three-dot menu and updates title & visualization', async () => {
    const user = userEvent.setup();
    mockUpdateWidget.mockResolvedValue({
      ...sampleDashboard.widgets[0],
      title: 'Enrolled Headcount',
      widgetType: 'BAR',
    });

    renderBuilder();
    await screen.findAllByText('120');

    await user.click(screen.getByLabelText('Widget menu for Total Students'));
    await user.click(screen.getByRole('menuitem', { name: /edit widget/i }));

    const titleInput = screen.getByLabelText(/widget title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'Enrolled Headcount');
    await user.selectOptions(screen.getByLabelText(/visualization type/i), 'BAR');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUpdateWidget).toHaveBeenCalledWith(
        101,
        expect.objectContaining({ title: 'Enrolled Headcount', widgetType: 'BAR' })
      );
    });
    expect(await screen.findByText('Enrolled Headcount')).toBeInTheDocument();
  });

  it('removes a widget after confirmation without deleting the saved metric', async () => {
    const user = userEvent.setup();
    mockRemoveWidget.mockResolvedValue(undefined);

    renderBuilder();
    await screen.findAllByText('120');

    await user.click(screen.getByLabelText('Widget menu for Total Students'));
    await user.click(screen.getByRole('menuitem', { name: /remove widget/i }));

    expect(screen.getByText(/your saved metric .* and dataset remain safe/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^remove widget$/i }));

    await waitFor(() => {
      expect(mockRemoveWidget).toHaveBeenCalledWith(101);
    });
  });

  it('adds an additional saved metric via + Add Insight modal', async () => {
    const user = userEvent.setup();
    mockAddWidget.mockResolvedValue({
      id: 103,
      dashboardId: 10,
      title: 'Average Attendance',
      widgetType: 'KPI',
      metricId: 503,
      metricName: 'Average Attendance',
      datasetId: 20,
      datasetName: 'Student Performance',
      configurationJson: null,
      posX: 0,
      posY: 2,
      width: 3,
      height: 1,
      lastRefreshedAt: null,
      createdAt: '2026-12-10T10:10:00',
      updatedAt: '2026-12-10T10:10:00',
    });

    renderBuilder();
    await screen.findAllByText('120');

    await user.click(screen.getByRole('button', { name: /\+ add insight/i }));
    await user.click(screen.getByText('Average Attendance'));
    await user.click(screen.getByRole('button', { name: /add to dashboard/i }));

    await waitFor(() => {
      expect(mockAddWidget).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ metricId: 503, title: 'Average Attendance' })
      );
    });
  });

  it('downloads complete dashboard as PDF with active filters', async () => {
    const user = userEvent.setup();
    renderBuilder();
    await screen.findAllByText('120');

    await user.click(screen.getByRole('button', { name: /download dashboard/i }));
    await waitFor(() => {
      expect(mockDownloadExport).toHaveBeenCalledWith(
        10,
        'pdf',
        expect.objectContaining({
          forceRefresh: false,
        })
      );
    });
  });

  it('toggles the collapsible filter bar to keep the canvas full-screen by default', async () => {
    const user = userEvent.setup();
    renderBuilder();
    await screen.findAllByText('120');

    expect(screen.queryByRole('button', { name: 'Department' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^filters$/i }));
    expect(screen.getByRole('button', { name: 'Department' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^filters/i }));
    expect(screen.queryByRole('button', { name: 'Department' })).not.toBeInTheDocument();
  });
});
