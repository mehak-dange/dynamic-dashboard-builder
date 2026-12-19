package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.dto.*;
import com.dashboard.dynamicdashboard.entities.*;
import com.dashboard.dynamicdashboard.enums.AuditAction;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import com.dashboard.dynamicdashboard.exceptions.BadRequestException;
import com.dashboard.dynamicdashboard.exceptions.ResourceNotFoundException;
import com.dashboard.dynamicdashboard.mappers.DashboardMapper;
import com.dashboard.dynamicdashboard.repositories.DashboardRepository;
import com.dashboard.dynamicdashboard.repositories.MetricDefinitionRepository;
import com.dashboard.dynamicdashboard.repositories.WidgetConfigRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class DashboardService {

    private final DashboardRepository dashboardRepository;
    private final WidgetConfigRepository widgetRepository;
    private final MetricDefinitionRepository metricRepository;
    private final DatasetService datasetService;
    private final MetricService metricService;
    private final ChartRecommendationService chartRecommendationService;
    private final WorkspaceAccessService accessService;
    private final AuditService auditService;
    private final DashboardMapper dashboardMapper;

    public DashboardService(
            DashboardRepository dashboardRepository,
            WidgetConfigRepository widgetRepository,
            MetricDefinitionRepository metricRepository,
            DatasetService datasetService,
            MetricService metricService,
            ChartRecommendationService chartRecommendationService,
            WorkspaceAccessService accessService,
            AuditService auditService,
            DashboardMapper dashboardMapper) {
        this.dashboardRepository = dashboardRepository;
        this.widgetRepository = widgetRepository;
        this.metricRepository = metricRepository;
        this.datasetService = datasetService;
        this.metricService = metricService;
        this.chartRecommendationService = chartRecommendationService;
        this.accessService = accessService;
        this.auditService = auditService;
        this.dashboardMapper = dashboardMapper;
    }

    @Transactional
    public DashboardResponse createDashboard(DashboardRequest request, Long userId) {
        WorkspaceMember member = accessService.requireMembership(
                request.workspaceId(),
                userId,
                WorkspaceRole.EDITOR
        );

        Dashboard dashboard = new Dashboard();
        dashboard.setName(request.name());
        dashboard.setDescription(request.description());
        dashboard.setLayoutConfig(request.layoutConfig());
        dashboard.setWorkspace(member.getWorkspace());
        dashboard.setCreatedBy(member.getUser());

        Dashboard saved = dashboardRepository.save(dashboard);

        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.DASHBOARD_CREATED,
                "DASHBOARD",
                saved.getId(),
                "Created dashboard '" + saved.getName() + "'"
        );

        return dashboardMapper.toDetailResponse(saved, List.of());
    }

    @Transactional
    public GenerateDashboardResponse generateDashboard(GenerateDashboardRequest request, Long userId) {
        Dataset dataset = datasetService.loadAuthorizedDataset(request.datasetId(), userId, WorkspaceRole.EDITOR);
        WorkspaceMember member = accessService.requireMembership(
                dataset.getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );

        List<MetricDefinitionResponse> createdMetrics = metricService.createMetrics(request, userId);

        Dashboard dashboard = new Dashboard();
        dashboard.setName(request.dashboardName().trim());
        dashboard.setDescription(request.dashboardDescription() == null ? null : request.dashboardDescription().trim());
        dashboard.setWorkspace(dataset.getWorkspace());
        dashboard.setCreatedBy(member.getUser());
        Dashboard savedDashboard = dashboardRepository.save(dashboard);

        record WidgetDraft(SelectedMetricDto selected, MetricDefinitionResponse metric) {}
        List<WidgetDraft> drafts = new ArrayList<>();
        for (int i = 0; i < request.selectedMetrics().size(); i++) {
            drafts.add(new WidgetDraft(request.selectedMetrics().get(i), createdMetrics.get(i)));
        }

        // Order KPI cards first, then charts, then tables for clean SaaS hierarchy
        drafts.sort(Comparator.comparingInt(d -> widgetOrderPriority(d.selected().widgetType())));

        List<GeneratedWidgetDto> generatedWidgets = new ArrayList<>();
        int rowCursor = 0;
        int colCursor = 0;

        for (WidgetDraft draft : drafts) {
            WidgetType widgetType = draft.selected().widgetType();
            ChartRecommendationService.WidgetSize size = chartRecommendationService.defaultSizeFor(widgetType);

            if (colCursor + size.width() > 12) {
                rowCursor++;
                colCursor = 0;
            }

            MetricDefinition metricEntity = metricRepository.findById(draft.metric().id())
                    .orElseThrow(() -> new ResourceNotFoundException("Metric not found after creation"));

            WidgetConfig widget = new WidgetConfig();
            widget.setDashboard(savedDashboard);
            widget.setTitle(draft.selected().name());
            widget.setWidgetType(widgetType);
            widget.setMetricDefinition(metricEntity);
            widget.setPosX(colCursor);
            widget.setPosY(rowCursor);
            widget.setWidth(size.width());
            widget.setHeight(size.height());
            WidgetConfig savedWidget = widgetRepository.save(widget);

            colCursor += size.width();
            if (colCursor >= 12) {
                rowCursor++;
                colCursor = 0;
            }

            String explanation = draft.selected().aggregationType() + "(" + draft.selected().metricField() + ")"
                    + (draft.selected().groupByField() != null ? " grouped by " + draft.selected().groupByField() : "");

            generatedWidgets.add(new GeneratedWidgetDto(
                    savedWidget.getId(),
                    savedWidget.getTitle(),
                    savedWidget.getWidgetType(),
                    metricEntity.getId(),
                    metricEntity.getName(),
                    explanation
            ));
        }

        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.DASHBOARD_CREATED,
                "DASHBOARD",
                savedDashboard.getId(),
                "Generated dashboard '" + savedDashboard.getName() + "' with " + generatedWidgets.size() + " widgets"
        );

        return new GenerateDashboardResponse(
                savedDashboard.getId(),
                savedDashboard.getName(),
                generatedWidgets.size(),
                generatedWidgets
        );
    }

    @Transactional(readOnly = true)
    public DashboardFilterMetadataResponse getDashboardFilters(Long dashboardId, Long userId) {
        loadAuthorizedDashboard(dashboardId, userId, WorkspaceRole.VIEWER);
        List<WidgetConfig> widgets = widgetRepository.findByDashboardIdOrderByPosYAscPosXAscIdAsc(dashboardId);

        Map<Long, Dataset> uniqueDatasets = new LinkedHashMap<>();
        for (WidgetConfig widget : widgets) {
            Dataset ds = widget.getMetricDefinition().getDataset();
            uniqueDatasets.putIfAbsent(ds.getId(), ds);
        }

        List<FilterOptionDto> allOptions = new ArrayList<>();
        for (Dataset ds : uniqueDatasets.values()) {
            Dataset detailed = datasetService.loadAuthorizedDataset(ds.getId(), userId, WorkspaceRole.VIEWER);
            allOptions.addAll(datasetService.buildFilterOptionsForDataset(detailed));
        }

        return new DashboardFilterMetadataResponse(dashboardId, allOptions);
    }

    @Transactional
    public DashboardResponse updateDashboardLayout(
            Long dashboardId,
            List<WidgetLayoutUpdateDto> updates,
            Long userId) {

        Dashboard dashboard = loadAuthorizedDashboard(dashboardId, userId, WorkspaceRole.EDITOR);
        WorkspaceMember member = accessService.requireMembership(
                dashboard.getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );

        List<WidgetConfig> existing = widgetRepository.findByDashboardIdOrderByPosYAscPosXAscIdAsc(dashboardId);
        Map<Long, WidgetConfig> byId = new HashMap<>();
        for (WidgetConfig w : existing) {
            byId.put(w.getId(), w);
        }

        for (WidgetLayoutUpdateDto dto : updates) {
            WidgetConfig widget = byId.get(dto.widgetId());
            if (widget == null) {
                throw new BadRequestException("Widget " + dto.widgetId() + " does not belong to this dashboard");
            }
            widget.setPosX(dto.posX());
            widget.setPosY(dto.posY());
            widget.setWidth(dto.width());
            widget.setHeight(dto.height());
            widgetRepository.save(widget);
        }

        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.DASHBOARD_UPDATED,
                "DASHBOARD",
                dashboardId,
                "Saved layout for dashboard '" + dashboard.getName() + "'"
        );

        List<WidgetConfig> refreshed = widgetRepository.findByDashboardIdOrderByPosYAscPosXAscIdAsc(dashboardId);
        return dashboardMapper.toDetailResponse(dashboard, refreshed);
    }

    private int widgetOrderPriority(WidgetType type) {
        return switch (type) {
            case KPI -> 0;
            case DONUT, PIE -> 1;
            case BAR, HORIZONTAL_BAR, LINE, AREA -> 2;
            case TABLE -> 3;
        };
    }

    @Transactional(readOnly = true)
    public List<DashboardResponse> getWorkspaceDashboards(Long workspaceId, Long userId) {
        accessService.requireMembership(workspaceId, userId, WorkspaceRole.VIEWER);
        return dashboardRepository.findByWorkspaceIdOrderByUpdatedAtDesc(workspaceId).stream()
                .map(dashboardMapper::toSummaryResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard(Long dashboardId, Long userId) {
        Dashboard dashboard = loadAuthorizedDashboard(dashboardId, userId, WorkspaceRole.VIEWER);
        List<WidgetConfig> widgets = widgetRepository.findByDashboardIdOrderByPosYAscPosXAscIdAsc(dashboardId);
        return dashboardMapper.toDetailResponse(dashboard, widgets);
    }

    @Transactional
    public DashboardResponse updateDashboard(Long dashboardId, DashboardUpdateRequest request, Long userId) {
        Dashboard dashboard = loadAuthorizedDashboard(dashboardId, userId, WorkspaceRole.EDITOR);
        WorkspaceMember member = accessService.requireMembership(
                dashboard.getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );

        dashboard.setName(request.name());
        dashboard.setDescription(request.description());
        dashboard.setLayoutConfig(request.layoutConfig());
        Dashboard saved = dashboardRepository.save(dashboard);

        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.DASHBOARD_UPDATED,
                "DASHBOARD",
                saved.getId(),
                "Updated dashboard '" + saved.getName() + "'"
        );

        List<WidgetConfig> widgets = widgetRepository.findByDashboardIdOrderByPosYAscPosXAscIdAsc(dashboardId);
        return dashboardMapper.toDetailResponse(saved, widgets);
    }

    @Transactional
    public void deleteDashboard(Long dashboardId, Long userId) {
        Dashboard dashboard = loadAuthorizedDashboard(dashboardId, userId, WorkspaceRole.EDITOR);
        WorkspaceMember member = accessService.requireMembership(
                dashboard.getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );

        String name = dashboard.getName();
        widgetRepository.deleteByDashboardId(dashboardId);
        dashboardRepository.delete(dashboard);

        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.DASHBOARD_DELETED,
                "DASHBOARD",
                dashboardId,
                "Deleted dashboard '" + name + "'"
        );
    }

    @Transactional(readOnly = true)
    public Dashboard loadAuthorizedDashboard(Long dashboardId, Long userId, WorkspaceRole requiredRole) {
        Dashboard dashboard = dashboardRepository.findByIdWithWorkspace(dashboardId)
                .orElseThrow(() -> new ResourceNotFoundException("Dashboard not found"));
        accessService.requireMembership(dashboard.getWorkspace().getId(), userId, requiredRole);
        return dashboard;
    }
}
