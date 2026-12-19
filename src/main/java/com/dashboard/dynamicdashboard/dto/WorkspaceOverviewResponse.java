package com.dashboard.dynamicdashboard.dto;

import java.time.LocalDateTime;
import java.util.List;

public record WorkspaceOverviewResponse(
        int totalWorkspaces,
        long totalDatasets,
        long totalDashboards,
        int totalMetrics,
        LocalDateTime latestDataRefresh,
        List<DashboardResponse> recentDashboards,
        List<AuditLogResponse> recentActivity
) {
}
