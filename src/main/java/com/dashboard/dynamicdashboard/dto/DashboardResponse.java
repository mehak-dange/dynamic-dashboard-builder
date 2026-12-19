package com.dashboard.dynamicdashboard.dto;

import java.time.LocalDateTime;
import java.util.List;

public record DashboardResponse(
        Long id,
        String name,
        String description,
        Long workspaceId,
        String createdByName,
        String layoutConfig,
        int widgetCount,
        List<WidgetResponse> widgets,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
