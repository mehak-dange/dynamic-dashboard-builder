package com.dashboard.dynamicdashboard.dto;

import java.util.List;

public record DatasetAnalysisResponse(
        Long datasetId,
        String datasetName,
        int rowCount,
        int columnCount,
        List<DatasetColumnSummaryDto> columnSummary,
        List<MetricSuggestionDto> suggestedMetrics
) {
}
