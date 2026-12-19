package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.dto.MetricDataPointDto;
import com.dashboard.dynamicdashboard.dto.MetricExecutionRequest;
import com.dashboard.dynamicdashboard.dto.MetricExplanationDto;
import com.dashboard.dynamicdashboard.dto.MetricResultResponse;
import com.dashboard.dynamicdashboard.entities.Dashboard;
import com.dashboard.dynamicdashboard.entities.WidgetConfig;
import com.dashboard.dynamicdashboard.entities.WorkspaceMember;
import com.dashboard.dynamicdashboard.enums.AuditAction;
import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import com.dashboard.dynamicdashboard.repositories.WidgetConfigRepository;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVPrinter;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class ExportService {

    private static final DateTimeFormatter TS_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final DashboardService dashboardService;
    private final WidgetConfigRepository widgetRepository;
    private final MetricService metricService;
    private final WorkspaceAccessService accessService;
    private final AuditService auditService;

    public ExportService(
            DashboardService dashboardService,
            WidgetConfigRepository widgetRepository,
            MetricService metricService,
            WorkspaceAccessService accessService,
            AuditService auditService) {
        this.dashboardService = dashboardService;
        this.widgetRepository = widgetRepository;
        this.metricService = metricService;
        this.accessService = accessService;
        this.auditService = auditService;
    }

    public record ExportFile(String filename, byte[] content) {
    }

    private record WidgetExportData(WidgetConfig widget, MetricResultResponse result) {
    }

    @Transactional
    public ExportFile exportDashboardCsv(Long dashboardId, Long userId) {
        return exportDashboardCsv(dashboardId, userId, MetricExecutionRequest.empty(false));
    }

    @Transactional
    public ExportFile exportDashboardCsv(
            Long dashboardId,
            Long userId,
            MetricExecutionRequest filterRequest) {
        Dashboard dashboard = dashboardService.loadAuthorizedDashboard(dashboardId, userId, WorkspaceRole.VIEWER);
        MetricExecutionRequest safeFilter = filterRequest == null
                ? MetricExecutionRequest.empty(false)
                : filterRequest;
        List<WidgetExportData> widgetData = collectWidgetData(dashboardId, userId, safeFilter);
        String activeFiltersSummary = summarizeActiveFilters(safeFilter);

        LocalDateTime exportedAt = LocalDateTime.now();
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        try (OutputStreamWriter writer = new OutputStreamWriter(out, StandardCharsets.UTF_8);
             CSVPrinter printer = new CSVPrinter(writer, CSVFormat.DEFAULT)) {

            printer.printRecord("Dashboard", dashboard.getName());
            printer.printRecord("Description", dashboard.getDescription() == null ? "" : dashboard.getDescription());
            printer.printRecord("Active Filters", activeFiltersSummary);
            printer.printRecord("Exported At", exportedAt.format(TS_FORMATTER));
            printer.println();

            for (WidgetExportData item : widgetData) {
                WidgetConfig widget = item.widget();
                MetricResultResponse result = item.result();
                MetricExplanationDto exp = result.explanation();

                printer.printRecord("Widget Title", widget.getTitle());
                printer.printRecord("Widget Type", widget.getWidgetType().name());
                printer.printRecord("Metric", exp.metricName());
                printer.printRecord("Dataset", exp.datasetName());
                printer.printRecord("Calculation", exp.safeQuerySummary());
                printer.printRecord("Applied Filters", exp.appliedFilters().isEmpty() ? "None" : String.join("; ", exp.appliedFilters()));
                printer.printRecord("Date Range", exp.dateRangeSummary());
                printer.printRecord("Last Calculated", result.calculatedAt().format(TS_FORMATTER));
                printer.printRecord("Summary Value", result.totalOrSummaryValue());
                printer.printRecord("Dimension / Label", "Value");
                for (MetricDataPointDto point : result.series()) {
                    printer.printRecord(point.label(), point.value());
                }
                printer.println();
            }

            if (widgetData.isEmpty()) {
                printer.printRecord("Info", "This dashboard currently has no configured widgets.");
            }
            printer.flush();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to generate CSV export", ex);
        }

        recordExportAudit(dashboard, userId, "CSV");
        return new ExportFile(toSafeSlug(dashboard.getName()) + "-export.csv", out.toByteArray());
    }

    @Transactional
    public ExportFile exportDashboardExcel(Long dashboardId, Long userId) {
        return exportDashboardExcel(dashboardId, userId, MetricExecutionRequest.empty(false));
    }

    @Transactional
    public ExportFile exportDashboardExcel(
            Long dashboardId,
            Long userId,
            MetricExecutionRequest filterRequest) {
        Dashboard dashboard = dashboardService.loadAuthorizedDashboard(dashboardId, userId, WorkspaceRole.VIEWER);
        MetricExecutionRequest safeFilter = filterRequest == null
                ? MetricExecutionRequest.empty(false)
                : filterRequest;
        List<WidgetExportData> widgetData = collectWidgetData(dashboardId, userId, safeFilter);
        String activeFiltersSummary = summarizeActiveFilters(safeFilter);
        LocalDateTime exportedAt = LocalDateTime.now();

        try (XSSFWorkbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {

            CellStyle headerStyle = createHeaderStyle(workbook);
            CellStyle labelStyle = createBoldStyle(workbook);

            Sheet summarySheet = workbook.createSheet("Summary");
            int rowIdx = 0;
            rowIdx = writeKeyValueRow(summarySheet, rowIdx, "Dashboard Name", dashboard.getName(), labelStyle);
            rowIdx = writeKeyValueRow(summarySheet, rowIdx, "Description",
                    dashboard.getDescription() == null ? "" : dashboard.getDescription(), labelStyle);
            rowIdx = writeKeyValueRow(summarySheet, rowIdx, "Workspace", dashboard.getWorkspace().getName(), labelStyle);
            rowIdx = writeKeyValueRow(summarySheet, rowIdx, "Active Filters", activeFiltersSummary, labelStyle);
            rowIdx = writeKeyValueRow(summarySheet, rowIdx, "Exported At", exportedAt.format(TS_FORMATTER), labelStyle);
            rowIdx = writeKeyValueRow(summarySheet, rowIdx, "Total Widgets", String.valueOf(widgetData.size()), labelStyle);
            rowIdx++;

            Row tableHeader = summarySheet.createRow(rowIdx++);
            String[] summaryCols = {"Widget Title", "Type", "Metric", "Dataset", "Summary Value", "Last Calculated"};
            for (int i = 0; i < summaryCols.length; i++) {
                Cell c = tableHeader.createCell(i);
                c.setCellValue(summaryCols[i]);
                c.setCellStyle(headerStyle);
            }

            for (WidgetExportData item : widgetData) {
                Row r = summarySheet.createRow(rowIdx++);
                r.createCell(0).setCellValue(item.widget().getTitle());
                r.createCell(1).setCellValue(item.widget().getWidgetType().name());
                r.createCell(2).setCellValue(item.result().explanation().metricName());
                r.createCell(3).setCellValue(item.result().explanation().datasetName());
                r.createCell(4).setCellValue(item.result().totalOrSummaryValue().doubleValue());
                r.createCell(5).setCellValue(item.result().calculatedAt().format(TS_FORMATTER));
            }
            for (int i = 0; i < summaryCols.length; i++) {
                summarySheet.autoSizeColumn(i);
            }

            Set<String> usedSheetNames = new HashSet<>();
            usedSheetNames.add("Summary");

            for (int idx = 0; idx < widgetData.size(); idx++) {
                WidgetExportData item = widgetData.get(idx);
                String sheetName = uniqueExcelSheetName(item.widget().getTitle(), idx + 1, usedSheetNames);
                Sheet sheet = workbook.createSheet(sheetName);
                populateWidgetSheet(sheet, item, headerStyle, labelStyle);
            }

            workbook.write(out);
            recordExportAudit(dashboard, userId, "Excel");
            return new ExportFile(toSafeSlug(dashboard.getName()) + "-export.xlsx", out.toByteArray());
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to generate Excel export", ex);
        }
    }

    private void populateWidgetSheet(
            Sheet sheet,
            WidgetExportData item,
            CellStyle headerStyle,
            CellStyle labelStyle) {

        MetricResultResponse result = item.result();
        MetricExplanationDto exp = result.explanation();
        int r = 0;

        r = writeKeyValueRow(sheet, r, "Widget Title", item.widget().getTitle(), labelStyle);
        r = writeKeyValueRow(sheet, r, "Widget Type", item.widget().getWidgetType().name(), labelStyle);
        r = writeKeyValueRow(sheet, r, "Metric Name", exp.metricName(), labelStyle);
        r = writeKeyValueRow(sheet, r, "Source Dataset", exp.datasetName(), labelStyle);
        r = writeKeyValueRow(sheet, r, "Aggregation", exp.aggregationType().name() + "(" + exp.metricField() + ")", labelStyle);
        r = writeKeyValueRow(sheet, r, "Group By", exp.groupByField() == null ? "None" : exp.groupByField(), labelStyle);
        r = writeKeyValueRow(sheet, r, "Explanation", exp.safeQuerySummary(), labelStyle);
        r = writeKeyValueRow(sheet, r, "Last Calculated", result.calculatedAt().format(TS_FORMATTER), labelStyle);
        r++;

        Row header = sheet.createRow(r++);
        Cell c0 = header.createCell(0);
        c0.setCellValue(exp.groupByField() == null ? "Metric" : exp.groupByField());
        c0.setCellStyle(headerStyle);

        Cell c1 = header.createCell(1);
        c1.setCellValue("Value");
        c1.setCellStyle(headerStyle);

        for (MetricDataPointDto point : result.series()) {
            Row dataRow = sheet.createRow(r++);
            dataRow.createCell(0).setCellValue(point.label());
            dataRow.createCell(1).setCellValue(point.value().doubleValue());
        }

        sheet.autoSizeColumn(0);
        sheet.autoSizeColumn(1);
    }

    private List<WidgetExportData> collectWidgetData(
            Long dashboardId,
            Long userId,
            MetricExecutionRequest filterRequest) {
        List<WidgetConfig> widgets = widgetRepository.findByDashboardIdOrderByPosYAscPosXAscIdAsc(dashboardId);
        List<WidgetExportData> results = new ArrayList<>(widgets.size());
        for (WidgetConfig widget : widgets) {
            MetricResultResponse result = metricService.executeSavedMetric(
                    widget.getMetricDefinition().getId(),
                    userId,
                    filterRequest
            );
            results.add(new WidgetExportData(widget, result));
        }
        return results;
    }

    private String summarizeActiveFilters(MetricExecutionRequest req) {
        List<String> parts = new ArrayList<>();
        for (var f : req.runtimeFilters()) {
            parts.add(f.field() + " " + f.operator().name() + " " + String.join(", ", f.resolvedValues()));
        }
        if (req.dateField() != null && (req.dateFrom() != null || req.dateTo() != null)) {
            parts.add(req.dateField()
                    + (req.dateFrom() != null ? " from " + req.dateFrom() : "")
                    + (req.dateTo() != null ? " to " + req.dateTo() : ""));
        }
        return parts.isEmpty() ? "None (All records)" : String.join("; ", parts);
    }

    private void recordExportAudit(Dashboard dashboard, Long userId, String format) {
        WorkspaceMember member = accessService.requireMembership(
                dashboard.getWorkspace().getId(),
                userId,
                WorkspaceRole.VIEWER
        );
        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.DASHBOARD_EXPORTED,
                "DASHBOARD",
                dashboard.getId(),
                "Exported dashboard '" + dashboard.getName() + "' as " + format
        );
    }

    private int writeKeyValueRow(Sheet sheet, int rowIdx, String key, String value, CellStyle labelStyle) {
        Row row = sheet.createRow(rowIdx);
        Cell keyCell = row.createCell(0);
        keyCell.setCellValue(key);
        keyCell.setCellStyle(labelStyle);
        row.createCell(1).setCellValue(value);
        return rowIdx + 1;
    }

    private CellStyle createHeaderStyle(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        style.setFillForegroundColor(IndexedColors.DARK_BLUE.getIndex());
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        Font font = workbook.createFont();
        font.setBold(true);
        font.setColor(IndexedColors.WHITE.getIndex());
        style.setFont(font);
        return style;
    }

    private CellStyle createBoldStyle(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        Font font = workbook.createFont();
        font.setBold(true);
        style.setFont(font);
        return style;
    }

    private String uniqueExcelSheetName(String rawTitle, int index, Set<String> used) {
        String cleaned = rawTitle.replaceAll("[\\\\/:?*\\[\\]]", " ").trim();
        if (cleaned.isEmpty()) {
            cleaned = "Widget " + index;
        }
        String candidate = cleaned.length() > 31 ? cleaned.substring(0, 31) : cleaned;
        int suffix = 1;
        while (!used.add(candidate)) {
            String tag = "_" + suffix++;
            int maxBase = 31 - tag.length();
            candidate = (cleaned.length() > maxBase ? cleaned.substring(0, maxBase) : cleaned) + tag;
        }
        return candidate;
    }

    private String toSafeSlug(String input) {
        String slug = input.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        return slug.isEmpty() ? "dashboard" : slug;
    }
}
