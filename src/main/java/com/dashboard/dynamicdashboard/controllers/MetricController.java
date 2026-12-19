package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.MetricDefinitionResponse;
import com.dashboard.dynamicdashboard.dto.MetricExecutionRequest;
import com.dashboard.dynamicdashboard.dto.MetricRequest;
import com.dashboard.dynamicdashboard.dto.MetricResultResponse;
import com.dashboard.dynamicdashboard.security.CustomUserDetails;
import com.dashboard.dynamicdashboard.services.MetricService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
public class MetricController {

    private final MetricService metricService;

    public MetricController(MetricService metricService) {
        this.metricService = metricService;
    }

    @PostMapping("/api/metrics")
    public ResponseEntity<MetricDefinitionResponse> createMetric(
            @Valid @RequestBody MetricRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(metricService.createMetric(request, currentUser.getId()));
    }

    @GetMapping("/api/datasets/{datasetId}/metrics")
    public ResponseEntity<List<MetricDefinitionResponse>> getDatasetMetrics(
            @PathVariable Long datasetId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(metricService.getDatasetMetrics(datasetId, currentUser.getId()));
    }

    @GetMapping("/api/workspaces/{workspaceId}/metrics")
    public ResponseEntity<List<MetricDefinitionResponse>> getWorkspaceMetrics(
            @PathVariable Long workspaceId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(metricService.getWorkspaceMetrics(workspaceId, currentUser.getId()));
    }

    @GetMapping("/api/metrics/{id}")
    public ResponseEntity<MetricDefinitionResponse> getMetric(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(metricService.getMetric(id, currentUser.getId()));
    }

    @PutMapping("/api/metrics/{id}")
    public ResponseEntity<MetricDefinitionResponse> updateMetric(
            @PathVariable Long id,
            @Valid @RequestBody MetricRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(metricService.updateMetric(id, request, currentUser.getId()));
    }

    @DeleteMapping("/api/metrics/{id}")
    public ResponseEntity<Void> deleteMetric(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        metricService.deleteMetric(id, currentUser.getId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/api/metrics/preview")
    public ResponseEntity<MetricResultResponse> previewMetric(
            @Valid @RequestBody MetricRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(metricService.previewMetric(request, currentUser.getId()));
    }

    @PostMapping("/api/metrics/{id}/execute")
    public ResponseEntity<MetricResultResponse> executeMetric(
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean forceRefresh,
            @RequestBody(required = false) @Valid MetricExecutionRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        MetricExecutionRequest effective = request != null
                ? new MetricExecutionRequest(
                        Boolean.TRUE.equals(request.forceRefresh()) || forceRefresh,
                        request.runtimeFilters(),
                        request.dateField(),
                        request.dateFrom(),
                        request.dateTo()
                )
                : MetricExecutionRequest.empty(forceRefresh);
        return ResponseEntity.ok(metricService.executeSavedMetric(id, currentUser.getId(), effective));
    }
}
