package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record GenerateDashboardRequest(
        @NotBlank(message = "Dashboard name is required")
        @Size(min = 2, max = 150, message = "Dashboard name must be between 2 and 150 characters")
        String dashboardName,

        String dashboardDescription,

        @NotNull(message = "Dataset ID is required")
        Long datasetId,

        @NotNull(message = "At least one metric selection is required")
        @Size(min = 1, message = "At least one metric must be selected")
        List<SelectedMetricDto> selectedMetrics
) {
}
