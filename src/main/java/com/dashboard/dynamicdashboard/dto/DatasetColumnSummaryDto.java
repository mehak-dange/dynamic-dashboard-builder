package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.ColumnDataType;

public record DatasetColumnSummaryDto(
        String columnName,
        String normalizedName,
        ColumnDataType dataType,
        boolean nullable,
        boolean numeric,
        boolean categorical,
        boolean dateCompatible,
        boolean booleanCompatible
) {
}
