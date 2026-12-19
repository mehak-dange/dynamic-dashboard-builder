package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.WidgetType;

public record GeneratedWidgetDto(
        Long widgetId,
        String title,
        WidgetType widgetType,
        Long metricId,
        String metricName,
        String explanation
) {
}
