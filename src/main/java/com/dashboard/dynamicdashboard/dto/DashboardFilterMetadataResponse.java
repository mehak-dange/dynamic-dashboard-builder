package com.dashboard.dynamicdashboard.dto;

import java.util.List;

public record DashboardFilterMetadataResponse(
        Long dashboardId,
        List<FilterOptionDto> filterFields
) {
}
