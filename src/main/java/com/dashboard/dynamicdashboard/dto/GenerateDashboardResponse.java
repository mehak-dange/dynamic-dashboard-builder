package com.dashboard.dynamicdashboard.dto;

import java.util.List;

public record GenerateDashboardResponse(
        Long dashboardId,
        String dashboardName,
        int widgetsCreated,
        List<GeneratedWidgetDto> widgets
) {
}
