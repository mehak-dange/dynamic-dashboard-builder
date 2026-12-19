package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.AggregationType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public record MetricRequest(
        @NotBlank(message = "Metric name is required")
        @Size(min = 2, max = 150, message = "Metric name must be between 2 and 150 characters")
        String name,

        @Size(max = 500, message = "Description must not exceed 500 characters")
        String description,

        @NotNull(message = "Dataset ID is required")
        Long datasetId,

        @NotBlank(message = "Metric field is required")
        String metricField,

        @NotNull(message = "Aggregation type is required")
        AggregationType aggregationType,

        String groupByField,

        @Valid
        List<MetricFilterDto> filters,

        String dateField,

        LocalDate dateFrom,

        LocalDate dateTo
) {
    public MetricRequest {
        name = name == null ? null : name.trim();
        description = description == null ? null : description.trim();
        metricField = metricField == null ? null : metricField.trim();
        groupByField = (groupByField == null || groupByField.isBlank()) ? null : groupByField.trim();
        dateField = (dateField == null || dateField.isBlank()) ? null : dateField.trim();
        filters = filters == null ? List.of() : filters;
    }
}
