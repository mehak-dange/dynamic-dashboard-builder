package com.dashboard.dynamicdashboard.dto;

import java.time.LocalDateTime;
import java.util.List;

public record DatasetResponse(
        Long id,
        String name,
        String description,
        String originalFileName,
        long fileSizeBytes,
        Long workspaceId,
        Long uploadedById,
        String uploadedByName,
        int rowCount,
        int columnCount,
        List<DatasetColumnResponse> columns,
        LocalDateTime lastRefreshedAt,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
