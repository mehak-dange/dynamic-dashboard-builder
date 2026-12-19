package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SelectedMetricDto(
        @NotBlank(message = "Metric name is required")
        @Size(min = 2, max = 150, message = "Metric name must be between 2 and 150 characters")
        String name,

        String description,

        @NotBlank(message = "Metric field is required")
        String metricField,

        @NotNull(message = "Aggregation type is required")
        AggregationType aggregationType,

        String groupByField,

        @NotNull(message = "Widget type is required")
        WidgetType widgetType
) {
    public SelectedMetricDto {
        name = name == null ? null : name.trim();
        description = description == null ? null : description.trim();
        metricField = metricField == null ? null : metricField.trim();
        groupByField = (groupByField == null || groupByField.isBlank()) ? null : groupByField.trim();
    }
}
