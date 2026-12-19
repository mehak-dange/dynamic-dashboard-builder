package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.AggregationType;
import java.time.LocalDateTime;
import java.util.List;

public record MetricExplanationDto(
        String metricName,
        String datasetName,
        String metricField,
        AggregationType aggregationType,
        String groupByField,
        List<String> appliedFilters,
        String dateRangeSummary,
        String safeQuerySummary,
        LocalDateTime lastCalculatedAt
) {
}
