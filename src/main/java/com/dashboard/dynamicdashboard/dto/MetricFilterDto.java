package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.FilterOperator;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record MetricFilterDto(
        @NotBlank(message = "Filter field is required")
        String field,

        @NotNull(message = "Filter operator is required")
        FilterOperator operator,

        @NotBlank(message = "Filter value is required")
        String value
) {
}
