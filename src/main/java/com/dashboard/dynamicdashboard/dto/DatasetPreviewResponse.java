package com.dashboard.dynamicdashboard.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public record DatasetPreviewResponse(
        Long datasetId,
        String datasetName,
        int totalRows,
        int page,
        int size,
        int totalPages,
        LocalDateTime lastRefreshedAt,
        List<DatasetColumnResponse> columns,
        List<Map<String, Object>> rows
) {
}
