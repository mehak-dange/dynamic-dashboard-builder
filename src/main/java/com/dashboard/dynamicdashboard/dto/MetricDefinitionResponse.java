package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.AggregationType;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record MetricDefinitionResponse(
        Long id,
        String name,
        String description,
        Long datasetId,
        String datasetName,
        Long workspaceId,
        String metricField,
        AggregationType aggregationType,
        String groupByField,
        List<MetricFilterDto> filters,
        String dateField,
        LocalDate dateFrom,
        LocalDate dateTo,
        String createdByName,
        LocalDateTime lastCalculatedAt,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
