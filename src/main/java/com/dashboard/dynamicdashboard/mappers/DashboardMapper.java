package com.dashboard.dynamicdashboard.mappers;

import com.dashboard.dynamicdashboard.dto.DashboardResponse;
import com.dashboard.dynamicdashboard.dto.WidgetResponse;
import com.dashboard.dynamicdashboard.entities.Dashboard;
import com.dashboard.dynamicdashboard.entities.WidgetConfig;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class DashboardMapper {

    public WidgetResponse toWidgetResponse(WidgetConfig widget) {
        return new WidgetResponse(
                widget.getId(),
                widget.getDashboard().getId(),
                widget.getTitle(),
                widget.getWidgetType(),
                widget.getMetricDefinition().getId(),
                widget.getMetricDefinition().getName(),
                widget.getMetricDefinition().getDataset().getId(),
                widget.getMetricDefinition().getDataset().getName(),
                widget.getConfigurationJson(),
                widget.getPosX(),
                widget.getPosY(),
                widget.getWidth(),
                widget.getHeight(),
                widget.getLastRefreshedAt(),
                widget.getCreatedAt(),
                widget.getUpdatedAt()
        );
    }

    public DashboardResponse toSummaryResponse(Dashboard dashboard) {
        return new DashboardResponse(
                dashboard.getId(),
                dashboard.getName(),
                dashboard.getDescription(),
                dashboard.getWorkspace().getId(),
                dashboard.getCreatedBy().getFullName(),
                dashboard.getLayoutConfig(),
                dashboard.getWidgets().size(),
                List.of(),
                dashboard.getCreatedAt(),
                dashboard.getUpdatedAt()
        );
    }

    public DashboardResponse toDetailResponse(Dashboard dashboard, List<WidgetConfig> orderedWidgets) {
        List<WidgetResponse> widgetResponses = orderedWidgets.stream()
                .map(this::toWidgetResponse)
                .toList();

        return new DashboardResponse(
                dashboard.getId(),
                dashboard.getName(),
                dashboard.getDescription(),
                dashboard.getWorkspace().getId(),
                dashboard.getCreatedBy().getFullName(),
                dashboard.getLayoutConfig(),
                widgetResponses.size(),
                widgetResponses,
                dashboard.getCreatedAt(),
                dashboard.getUpdatedAt()
        );
    }
}
