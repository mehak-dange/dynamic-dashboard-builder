package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.MetricExecutionRequest;
import com.dashboard.dynamicdashboard.dto.MetricResultResponse;
import com.dashboard.dynamicdashboard.dto.WidgetRequest;
import com.dashboard.dynamicdashboard.dto.WidgetResponse;
import com.dashboard.dynamicdashboard.security.CustomUserDetails;
import com.dashboard.dynamicdashboard.services.WidgetService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
public class WidgetController {

    private final WidgetService widgetService;

    public WidgetController(WidgetService widgetService) {
        this.widgetService = widgetService;
    }

    @PostMapping("/api/dashboards/{dashboardId}/widgets")
    public ResponseEntity<WidgetResponse> addWidget(
            @PathVariable Long dashboardId,
            @Valid @RequestBody WidgetRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(widgetService.addWidget(dashboardId, request, currentUser.getId()));
    }

    @GetMapping("/api/dashboards/{dashboardId}/widgets")
    public ResponseEntity<List<WidgetResponse>> getWidgets(
            @PathVariable Long dashboardId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(widgetService.getDashboardWidgets(dashboardId, currentUser.getId()));
    }

    @PutMapping("/api/widgets/{id}")
    public ResponseEntity<WidgetResponse> updateWidget(
            @PathVariable Long id,
            @Valid @RequestBody WidgetRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(widgetService.updateWidget(id, request, currentUser.getId()));
    }

    @DeleteMapping("/api/widgets/{id}")
    public ResponseEntity<Void> deleteWidget(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        widgetService.deleteWidget(id, currentUser.getId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/api/widgets/{id}/refresh")
    public ResponseEntity<MetricResultResponse> refreshWidget(
            @PathVariable Long id,
            @RequestBody(required = false) @Valid MetricExecutionRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(widgetService.refreshWidget(
                id,
                currentUser.getId(),
                request != null ? request : MetricExecutionRequest.empty(true)
        ));
    }
}
