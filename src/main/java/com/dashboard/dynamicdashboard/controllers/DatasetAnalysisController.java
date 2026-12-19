package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.DatasetAnalysisResponse;
import com.dashboard.dynamicdashboard.dto.GenerateDashboardRequest;
import com.dashboard.dynamicdashboard.dto.GenerateDashboardResponse;
import com.dashboard.dynamicdashboard.security.CustomUserDetails;
import com.dashboard.dynamicdashboard.services.DashboardService;
import com.dashboard.dynamicdashboard.services.DatasetService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
public class DatasetAnalysisController {

    private final DatasetService datasetService;
    private final DashboardService dashboardService;

    public DatasetAnalysisController(
            DatasetService datasetService,
            DashboardService dashboardService) {
        this.datasetService = datasetService;
        this.dashboardService = dashboardService;
    }

    @GetMapping("/api/datasets/{id}/analyze")
    public ResponseEntity<DatasetAnalysisResponse> analyzeDataset(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(datasetService.analyzeDataset(id, currentUser.getId()));
    }

    @PostMapping("/api/dashboards/generate")
    public ResponseEntity<GenerateDashboardResponse> generateDashboard(
            @Valid @RequestBody GenerateDashboardRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(dashboardService.generateDashboard(request, currentUser.getId()));
    }
}
