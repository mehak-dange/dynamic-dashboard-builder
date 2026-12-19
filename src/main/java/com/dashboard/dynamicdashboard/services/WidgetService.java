package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.dto.MetricExecutionRequest;
import com.dashboard.dynamicdashboard.dto.MetricResultResponse;
import com.dashboard.dynamicdashboard.dto.WidgetRequest;
import com.dashboard.dynamicdashboard.dto.WidgetResponse;
import com.dashboard.dynamicdashboard.entities.Dashboard;
import com.dashboard.dynamicdashboard.entities.MetricDefinition;
import com.dashboard.dynamicdashboard.entities.WidgetConfig;
import com.dashboard.dynamicdashboard.entities.WorkspaceMember;
import com.dashboard.dynamicdashboard.enums.AuditAction;
import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import com.dashboard.dynamicdashboard.exceptions.BadRequestException;
import com.dashboard.dynamicdashboard.exceptions.ResourceNotFoundException;
import com.dashboard.dynamicdashboard.mappers.DashboardMapper;
import com.dashboard.dynamicdashboard.repositories.WidgetConfigRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class WidgetService {

    private final WidgetConfigRepository widgetRepository;
    private final DashboardService dashboardService;
    private final MetricService metricService;
    private final WorkspaceAccessService accessService;
    private final AuditService auditService;
    private final DashboardMapper dashboardMapper;

    public WidgetService(
            WidgetConfigRepository widgetRepository,
            DashboardService dashboardService,
            MetricService metricService,
            WorkspaceAccessService accessService,
            AuditService auditService,
            DashboardMapper dashboardMapper) {
        this.widgetRepository = widgetRepository;
        this.dashboardService = dashboardService;
        this.metricService = metricService;
        this.accessService = accessService;
        this.auditService = auditService;
        this.dashboardMapper = dashboardMapper;
    }

    @Transactional
    public WidgetResponse addWidget(Long dashboardId, WidgetRequest request, Long userId) {
        Dashboard dashboard = dashboardService.loadAuthorizedDashboard(dashboardId, userId, WorkspaceRole.EDITOR);
        MetricDefinition metric = metricService.loadAuthorizedMetric(request.metricId(), userId, WorkspaceRole.VIEWER);

        if (!metric.getDataset().getWorkspace().getId().equals(dashboard.getWorkspace().getId())) {
            throw new BadRequestException("Metric does not belong to this dashboard's workspace");
        }

        WidgetConfig widget = new WidgetConfig();
        widget.setDashboard(dashboard);
        applyRequest(widget, request, metric);
        WidgetConfig saved = widgetRepository.save(widget);

        WorkspaceMember member = accessService.requireMembership(
                dashboard.getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );
        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.WIDGET_CREATED,
                "WIDGET",
                saved.getId(),
                "Added widget '" + saved.getTitle() + "' (" + saved.getWidgetType() + ") to dashboard '" + dashboard.getName() + "'"
        );

        return dashboardMapper.toWidgetResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<WidgetResponse> getDashboardWidgets(Long dashboardId, Long userId) {
        dashboardService.loadAuthorizedDashboard(dashboardId, userId, WorkspaceRole.VIEWER);
        return widgetRepository.findByDashboardIdOrderByPosYAscPosXAscIdAsc(dashboardId).stream()
                .map(dashboardMapper::toWidgetResponse)
                .toList();
    }

    @Transactional
    public WidgetResponse updateWidget(Long widgetId, WidgetRequest request, Long userId) {
        WidgetConfig widget = loadAuthorizedWidget(widgetId, userId, WorkspaceRole.EDITOR);
        MetricDefinition metric = metricService.loadAuthorizedMetric(request.metricId(), userId, WorkspaceRole.VIEWER);

        if (!metric.getDataset().getWorkspace().getId().equals(widget.getDashboard().getWorkspace().getId())) {
            throw new BadRequestException("Metric does not belong to this dashboard's workspace");
        }

        applyRequest(widget, request, metric);
        WidgetConfig saved = widgetRepository.save(widget);

        WorkspaceMember member = accessService.requireMembership(
                widget.getDashboard().getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );
        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.WIDGET_UPDATED,
                "WIDGET",
                saved.getId(),
                "Updated widget '" + saved.getTitle() + "'"
        );

        return dashboardMapper.toWidgetResponse(saved);
    }

    @Transactional
    public void deleteWidget(Long widgetId, Long userId) {
        WidgetConfig widget = loadAuthorizedWidget(widgetId, userId, WorkspaceRole.EDITOR);
        WorkspaceMember member = accessService.requireMembership(
                widget.getDashboard().getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );

        String title = widget.getTitle();
        widgetRepository.delete(widget);

        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.WIDGET_DELETED,
                "WIDGET",
                widgetId,
                "Removed widget '" + title + "'"
        );
    }

    @Transactional
    public MetricResultResponse refreshWidget(Long widgetId, Long userId) {
        return refreshWidget(widgetId, userId, MetricExecutionRequest.empty(true));
    }

    @Transactional
    public MetricResultResponse refreshWidget(
            Long widgetId,
            Long userId,
            MetricExecutionRequest executionRequest) {
        WidgetConfig widget = loadAuthorizedWidget(widgetId, userId, WorkspaceRole.VIEWER);
        MetricExecutionRequest safeExec = executionRequest == null
                ? MetricExecutionRequest.empty(true)
                : executionRequest;
        MetricResultResponse result = metricService.executeSavedMetric(
                widget.getMetricDefinition().getId(),
                userId,
                safeExec
        );
        if (safeExec.runtimeFilters().isEmpty() && safeExec.dateFrom() == null && safeExec.dateTo() == null) {
            widget.setLastRefreshedAt(result.calculatedAt());
            widgetRepository.save(widget);
        }
        return result;
    }

    private WidgetConfig loadAuthorizedWidget(Long widgetId, Long userId, WorkspaceRole requiredRole) {
        WidgetConfig widget = widgetRepository.findByIdWithDetails(widgetId)
                .orElseThrow(() -> new ResourceNotFoundException("Widget not found"));
        accessService.requireMembership(widget.getDashboard().getWorkspace().getId(), userId, requiredRole);
        return widget;
    }

    private void applyRequest(WidgetConfig widget, WidgetRequest request, MetricDefinition metric) {
        widget.setTitle(request.title());
        widget.setWidgetType(request.widgetType());
        widget.setMetricDefinition(metric);
        widget.setConfigurationJson(request.configurationJson());
        widget.setPosX(request.posX() == null ? 0 : request.posX());
        widget.setPosY(request.posY() == null ? 0 : request.posY());
        widget.setWidth(request.width() == null ? 6 : request.width());
        widget.setHeight(request.height() == null ? 2 : request.height());
    }
}
