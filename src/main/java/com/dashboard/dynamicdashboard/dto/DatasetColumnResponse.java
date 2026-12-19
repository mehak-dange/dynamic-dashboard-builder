package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.ColumnDataType;

public record DatasetColumnResponse(
        Long id,
        String columnName,
        String normalizedName,
        int columnIndex,
        ColumnDataType dataType,
        boolean nullable,
        boolean numeric,
        boolean categorical,
        boolean dateCompatible
) {
}
