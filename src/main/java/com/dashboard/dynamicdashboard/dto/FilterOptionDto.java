package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.ColumnDataType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record FilterOptionDto(
        Long datasetId,
        String datasetName,
        String columnName,
        String normalizedName,
        ColumnDataType dataType,
        boolean numeric,
        boolean categorical,
        boolean dateCompatible,
        List<String> distinctValues,
        BigDecimal minValue,
        BigDecimal maxValue,
        LocalDate minDate,
        LocalDate maxDate
) {
}
