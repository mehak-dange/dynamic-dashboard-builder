package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import java.util.List;

public record MetricSuggestionDto(
        String suggestedName,
        String description,
        AggregationType aggregationType,
        String metricField,
        String groupByField,
        WidgetType suggestedVisualization,
        String reasoning
) {
}
