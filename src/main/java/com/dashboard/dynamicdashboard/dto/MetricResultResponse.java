package com.dashboard.dynamicdashboard.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record MetricResultResponse(
        Long metricId,
        String metricName,
        BigDecimal totalOrSummaryValue,
        List<MetricDataPointDto> series,
        MetricExplanationDto explanation,
        boolean fromCache,
        long executionTimeMs,
        LocalDateTime calculatedAt
) {
    public MetricResultResponse withCacheStatus(boolean cached, long elapsedMs) {
        return new MetricResultResponse(
                metricId,
                metricName,
                totalOrSummaryValue,
                series,
                explanation,
                cached,
                elapsedMs,
                calculatedAt
        );
    }
}
