package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.MetricExecutionRequest;
import com.dashboard.dynamicdashboard.security.CustomUserDetails;
import com.dashboard.dynamicdashboard.services.DashboardPdfExportService;
import com.dashboard.dynamicdashboard.services.ExportService;
import jakarta.validation.Valid;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/dashboards/{dashboardId}/export")
public class ExportController {

    private static final MediaType XLSX_MEDIA_TYPE = MediaType.parseMediaType(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    private final ExportService exportService;
    private final DashboardPdfExportService pdfExportService;

    public ExportController(ExportService exportService, DashboardPdfExportService pdfExportService) {
        this.exportService = exportService;
        this.pdfExportService = pdfExportService;
    }

    @GetMapping("/csv")
    public ResponseEntity<byte[]> exportCsv(
            @PathVariable Long dashboardId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return buildCsvResponse(exportService.exportDashboardCsv(dashboardId, currentUser.getId()));
    }

    @PostMapping("/csv")
    public ResponseEntity<byte[]> exportFilteredCsv(
            @PathVariable Long dashboardId,
            @RequestBody(required = false) @Valid MetricExecutionRequest filterRequest,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return buildCsvResponse(exportService.exportDashboardCsv(dashboardId, currentUser.getId(), filterRequest));
    }

    @GetMapping("/excel")
    public ResponseEntity<byte[]> exportExcel(
            @PathVariable Long dashboardId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return buildExcelResponse(exportService.exportDashboardExcel(dashboardId, currentUser.getId()));
    }

    @PostMapping("/excel")
    public ResponseEntity<byte[]> exportFilteredExcel(
            @PathVariable Long dashboardId,
            @RequestBody(required = false) @Valid MetricExecutionRequest filterRequest,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return buildExcelResponse(exportService.exportDashboardExcel(dashboardId, currentUser.getId(), filterRequest));
    }

    @GetMapping("/pdf")
    public ResponseEntity<byte[]> exportPdf(
            @PathVariable Long dashboardId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return buildPdfResponse(pdfExportService.exportDashboardPdf(dashboardId, currentUser.getId(), null));
    }

    @PostMapping("/pdf")
    public ResponseEntity<byte[]> exportFilteredPdf(
            @PathVariable Long dashboardId,
            @RequestBody(required = false) @Valid MetricExecutionRequest filterRequest,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return buildPdfResponse(pdfExportService.exportDashboardPdf(dashboardId, currentUser.getId(), filterRequest));
    }

    private ResponseEntity<byte[]> buildCsvResponse(ExportService.ExportFile file) {
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(file.filename()).build().toString())
                .body(file.content());
    }

    private ResponseEntity<byte[]> buildExcelResponse(ExportService.ExportFile file) {
        return ResponseEntity.ok()
                .contentType(XLSX_MEDIA_TYPE)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(file.filename()).build().toString())
                .body(file.content());
    }

    private ResponseEntity<byte[]> buildPdfResponse(ExportService.ExportFile file) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(file.filename()).build().toString())
                .body(file.content());
    }
}
