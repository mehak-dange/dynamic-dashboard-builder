package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.*;
import com.dashboard.dynamicdashboard.security.CustomUserDetails;
import com.dashboard.dynamicdashboard.services.DashboardService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
public class DashboardController {

    private final DashboardService dashboardService;

    public DashboardController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @PostMapping("/api/dashboards")
    public ResponseEntity<DashboardResponse> createDashboard(
            @Valid @RequestBody DashboardRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(dashboardService.createDashboard(request, currentUser.getId()));
    }

    @GetMapping("/api/dashboards/{id}/filters")
    public ResponseEntity<DashboardFilterMetadataResponse> getDashboardFilters(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(dashboardService.getDashboardFilters(id, currentUser.getId()));
    }

    @PostMapping("/api/dashboards/{id}/filters")
    public ResponseEntity<DashboardFilterMetadataResponse> getCascadingDashboardFilters(
            @PathVariable Long id,
            @RequestBody(required = false) @Valid MetricExecutionRequest activeFilters,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(dashboardService.getCascadingDashboardFilters(id, activeFilters, currentUser.getId()));
    }

    @PostMapping("/api/dashboards/{id}/duplicate")
    public ResponseEntity<DashboardResponse> duplicateDashboard(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(dashboardService.duplicateDashboard(id, currentUser.getId()));
    }

    @PutMapping("/api/dashboards/{id}/layout")
    public ResponseEntity<DashboardResponse> updateDashboardLayout(
            @PathVariable Long id,
            @Valid @RequestBody List<WidgetLayoutUpdateDto> updates,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(dashboardService.updateDashboardLayout(id, updates, currentUser.getId()));
    }

    @GetMapping("/api/workspaces/{workspaceId}/dashboards")
    public ResponseEntity<List<DashboardResponse>> getWorkspaceDashboards(
            @PathVariable Long workspaceId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(dashboardService.getWorkspaceDashboards(workspaceId, currentUser.getId()));
    }

    @GetMapping("/api/dashboards/{id}")
    public ResponseEntity<DashboardResponse> getDashboard(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(dashboardService.getDashboard(id, currentUser.getId()));
    }

    @PutMapping("/api/dashboards/{id}")
    public ResponseEntity<DashboardResponse> updateDashboard(
            @PathVariable Long id,
            @Valid @RequestBody DashboardUpdateRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(dashboardService.updateDashboard(id, request, currentUser.getId()));
    }

    @DeleteMapping("/api/dashboards/{id}")
    public ResponseEntity<Void> deleteDashboard(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        dashboardService.deleteDashboard(id, currentUser.getId());
        return ResponseEntity.noContent().build();
    }
}
