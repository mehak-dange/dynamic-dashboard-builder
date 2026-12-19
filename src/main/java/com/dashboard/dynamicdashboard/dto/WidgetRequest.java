package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.WidgetType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record WidgetRequest(
        @NotBlank(message = "Widget title is required")
        @Size(min = 2, max = 150, message = "Widget title must be between 2 and 150 characters")
        String title,

        @NotNull(message = "Widget type is required")
        WidgetType widgetType,

        @NotNull(message = "Metric ID is required")
        Long metricId,

        @Size(max = 4000, message = "Widget configuration is too large")
        String configurationJson,

        @Min(value = 0, message = "posX must be >= 0")
        Integer posX,

        @Min(value = 0, message = "posY must be >= 0")
        Integer posY,

        @Min(value = 1, message = "Width must be between 1 and 12")
        @Max(value = 12, message = "Width must be between 1 and 12")
        Integer width,

        @Min(value = 1, message = "Height must be between 1 and 6")
        @Max(value = 6, message = "Height must be between 1 and 6")
        Integer height
) {
    public WidgetRequest {
        title = title == null ? null : title.trim();
    }
}
