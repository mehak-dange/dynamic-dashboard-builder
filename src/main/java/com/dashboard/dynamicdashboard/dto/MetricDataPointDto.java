package com.dashboard.dynamicdashboard.dto;

import java.math.BigDecimal;

public record MetricDataPointDto(
        String label,
        BigDecimal value
) {
}
