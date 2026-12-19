package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.DatasetPreviewResponse;
import com.dashboard.dynamicdashboard.dto.DatasetResponse;
import com.dashboard.dynamicdashboard.dto.FilterOptionDto;
import com.dashboard.dynamicdashboard.security.CustomUserDetails;
import com.dashboard.dynamicdashboard.services.DatasetService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
public class DatasetController {

    private final DatasetService datasetService;

    public DatasetController(DatasetService datasetService) {
        this.datasetService = datasetService;
    }

    @PostMapping(value = "/api/datasets/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<DatasetResponse> uploadDataset(
            @RequestParam Long workspaceId,
            @RequestParam String name,
            @RequestParam(required = false) String description,
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(datasetService.uploadCsv(workspaceId, name, description, file, currentUser.getId()));
    }

    @GetMapping("/api/workspaces/{workspaceId}/datasets")
    public ResponseEntity<List<DatasetResponse>> getWorkspaceDatasets(
            @PathVariable Long workspaceId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(datasetService.getWorkspaceDatasets(workspaceId, currentUser.getId()));
    }

    @GetMapping("/api/datasets/{id}")
    public ResponseEntity<DatasetResponse> getDataset(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(datasetService.getDataset(id, currentUser.getId()));
    }

    @GetMapping("/api/datasets/{id}/preview")
    public ResponseEntity<DatasetPreviewResponse> previewDataset(
            @PathVariable Long id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(datasetService.previewDataset(id, page, size, currentUser.getId()));
    }

    @GetMapping("/api/datasets/{id}/filter-options")
    public ResponseEntity<List<FilterOptionDto>> getFilterOptions(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(datasetService.getFilterOptions(id, currentUser.getId()));
    }

    @DeleteMapping("/api/datasets/{id}")
    public ResponseEntity<Void> deleteDataset(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        datasetService.deleteDataset(id, currentUser.getId());
        return ResponseEntity.noContent().build();
    }
}
