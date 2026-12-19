package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.WidgetType;
import java.time.LocalDateTime;

public record WidgetResponse(
        Long id,
        Long dashboardId,
        String title,
        WidgetType widgetType,
        Long metricId,
        String metricName,
        Long datasetId,
        String datasetName,
        String configurationJson,
        int posX,
        int posY,
        int width,
        int height,
        LocalDateTime lastRefreshedAt,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
