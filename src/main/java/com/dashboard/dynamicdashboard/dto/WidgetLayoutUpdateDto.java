package com.dashboard.dynamicdashboard.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record WidgetLayoutUpdateDto(
        @NotNull Long widgetId,
        @Min(0) int posX,
        @Min(0) int posY,
        @Min(1) @Max(12) int width,
        @Min(1) @Max(6) int height
) {
}
