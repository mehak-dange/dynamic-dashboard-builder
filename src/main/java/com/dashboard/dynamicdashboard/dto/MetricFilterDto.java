package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.FilterOperator;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record MetricFilterDto(
        @NotBlank(message = "Filter field is required")
        String field,

        @NotNull(message = "Filter operator is required")
        FilterOperator operator,

        String value,

        List<String> values
) {
    public MetricFilterDto(String field, FilterOperator operator, String value) {
        this(field, operator, value, null);
    }

    public MetricFilterDto {
        values = values == null ? List.of() : values.stream()
                .filter(v -> v != null && !v.isBlank())
                .map(String::trim)
                .toList();
    }

    public List<String> resolvedValues() {
        if (!values.isEmpty()) {
            return values;
        }
        if (value == null || value.isBlank()) {
            return List.of();
        }
        if (operator == FilterOperator.IN) {
            return java.util.Arrays.stream(value.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();
        }
        return List.of(value.trim());
    }
}
