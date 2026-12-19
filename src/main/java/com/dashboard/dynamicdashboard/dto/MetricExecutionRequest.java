package com.dashboard.dynamicdashboard.dto;

import jakarta.validation.Valid;

import java.time.LocalDate;
import java.util.List;

public record MetricExecutionRequest(
        Boolean forceRefresh,

        @Valid
        List<MetricFilterDto> runtimeFilters,

        String dateField,

        LocalDate dateFrom,

        LocalDate dateTo
) {
    public MetricExecutionRequest {
        runtimeFilters = runtimeFilters == null ? List.of() : runtimeFilters;
        dateField = (dateField == null || dateField.isBlank()) ? null : dateField.trim();
    }

    public static MetricExecutionRequest empty(boolean forceRefresh) {
        return new MetricExecutionRequest(forceRefresh, List.of(), null, null, null);
    }
}
