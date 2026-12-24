package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.dto.MetricDataPointDto;
import com.dashboard.dynamicdashboard.dto.MetricExecutionRequest;
import com.dashboard.dynamicdashboard.dto.MetricExplanationDto;
import com.dashboard.dynamicdashboard.dto.MetricResultResponse;
import com.dashboard.dynamicdashboard.entities.Dashboard;
import com.dashboard.dynamicdashboard.entities.WidgetConfig;
import com.dashboard.dynamicdashboard.entities.WorkspaceMember;
import com.dashboard.dynamicdashboard.enums.AuditAction;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import com.dashboard.dynamicdashboard.repositories.WidgetConfigRepository;
import com.lowagie.text.*;
import com.lowagie.text.Font;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.List;

/**
 * Generates a polished, multi-page Landscape A4 PDF report for an entire dashboard,
 * including Executive Summary KPI cards, vector-rendered charts (BAR, HORIZONTAL_BAR,
 * LINE, AREA, PIE, DONUT), formatted tables, active filters, date ranges, and timestamps.
 */
@Service
public class DashboardPdfExportService {

    private static final DateTimeFormatter TS_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final DecimalFormat INT_FMT = new DecimalFormat("#,##0");
    private static final DecimalFormat DEC_FMT = new DecimalFormat("#,##0.00");

    private static final Color NAVY = new Color(10, 15, 29);
    private static final Color SURFACE = new Color(248, 250, 252);
    private static final Color CARD_BORDER = new Color(203, 213, 225);
    private static final Color TEXT_DARK = new Color(15, 23, 42);
    private static final Color TEXT_MUTED = new Color(71, 85, 105);
    private static final Color GRID_LINE = new Color(226, 232, 240);
    private static final Color INDIGO = new Color(99, 102, 241);

    private static final Color[] PALETTE = {
            new Color(99, 102, 241),   // Indigo
            new Color(20, 184, 166),   // Teal
            new Color(139, 92, 246),   // Violet
            new Color(56, 189, 248),   // Sky
            new Color(16, 185, 129),   // Emerald
            new Color(245, 158, 11),   // Amber
            new Color(236, 72, 153),   // Pink
            new Color(59, 130, 246)    // Blue
    };

    private static final Font F_BRAND = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, new Color(45, 212, 191));
    private static final Font F_TITLE = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 20, Color.WHITE);
    private static final Font F_SUB = FontFactory.getFont(FontFactory.HELVETICA, 9.5f, new Color(203, 213, 225));
    private static final Font F_SECTION = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12, NAVY);
    private static final Font F_KPI_LBL = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, TEXT_MUTED);
    private static final Font F_KPI_VAL = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 16, NAVY);
    private static final Font F_KPI_META = FontFactory.getFont(FontFactory.HELVETICA, 7, INDIGO);
    private static final Font F_BODY = FontFactory.getFont(FontFactory.HELVETICA, 9, TEXT_DARK);
    private static final Font F_SMALL = FontFactory.getFont(FontFactory.HELVETICA, 7.5f, TEXT_MUTED);
    private static final Font F_CARD_T = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, NAVY);
    private static final Font F_TH = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, Color.WHITE);

    private final DashboardService dashboardService;
    private final WidgetConfigRepository widgetRepository;
    private final MetricService metricService;
    private final WorkspaceAccessService accessService;
    private final AuditService auditService;

    public DashboardPdfExportService(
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

    private record WidgetReportItem(WidgetConfig widget, MetricResultResponse result) {}

    @Transactional
    public ExportService.ExportFile exportDashboardPdf(
            Long dashboardId,
            Long userId,
            MetricExecutionRequest filterRequest) {

        Dashboard dashboard = dashboardService.loadAuthorizedDashboard(dashboardId, userId, WorkspaceRole.VIEWER);
        MetricExecutionRequest safeFilter = filterRequest == null
                ? MetricExecutionRequest.empty(false)
                : filterRequest;

        List<WidgetConfig> widgets = widgetRepository.findByDashboardIdOrderByPosYAscPosXAscIdAsc(dashboardId);
        List<WidgetReportItem> kpis = new ArrayList<>();
        List<WidgetReportItem> visuals = new ArrayList<>();
        Set<String> datasetNames = new LinkedHashSet<>();

        for (WidgetConfig w : widgets) {
            MetricResultResponse result = metricService.executeSavedMetric(w.getMetricDefinition().getId(), userId, safeFilter);
            if (result.explanation() != null && result.explanation().datasetName() != null) {
                datasetNames.add(result.explanation().datasetName());
            }
            WidgetReportItem item = new WidgetReportItem(w, result);
            if (w.getWidgetType() == WidgetType.KPI) {
                kpis.add(item);
            } else {
                visuals.add(item);
            }
        }

        String datasetLabel = datasetNames.isEmpty() ? "N/A" : String.join(", ", datasetNames);
        String activeFilters = summarizeFilters(safeFilter);
        String dateRangeSummary = summarizeDateRange(safeFilter);
        String generatedAt = LocalDateTime.now().format(TS_FMT);

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Rectangle pageSize = PageSize.A4.rotate(); // 842 x 595 pt
        Document document = new Document(pageSize, 32, 32, 28, 36);

        try {
            PdfWriter writer = PdfWriter.getInstance(document, out);
            writer.setPageEvent(new FooterPageEvent(dashboard.getName(), generatedAt));
            document.open();

            // Header Banner
            document.add(buildHeaderBanner(dashboard, datasetLabel, activeFilters, dateRangeSummary, generatedAt));
            document.add(Chunk.NEWLINE);

            // Empty dashboard handling
            if (kpis.isEmpty() && visuals.isEmpty()) {
                PdfPTable emptyBox = new PdfPTable(1);
                emptyBox.setWidthPercentage(100);
                PdfPCell cell = new PdfPCell();
                cell.setBackgroundColor(SURFACE);
                cell.setBorderColor(CARD_BORDER);
                cell.setPadding(36);
                cell.setHorizontalAlignment(Element.ALIGN_CENTER);
                Paragraph p1 = new Paragraph("No widgets configured on this dashboard yet.", F_SECTION);
                p1.setAlignment(Element.ALIGN_CENTER);
                Paragraph p2 = new Paragraph("Add KPIs or chart widgets in InsightForge, then export the report again.", F_BODY);
                p2.setAlignment(Element.ALIGN_CENTER);
                p2.setSpacingBefore(8);
                cell.addElement(p1);
                cell.addElement(p2);
                emptyBox.addCell(cell);
                document.add(emptyBox);
            } else {
                // Executive Summary KPI Section
                if (!kpis.isEmpty()) {
                    Paragraph kpiHeading = new Paragraph("EXECUTIVE SUMMARY  (" + kpis.size() + " KPI Metrics)", F_SECTION);
                    kpiHeading.setSpacingBefore(4);
                    kpiHeading.setSpacingAfter(8);
                    document.add(kpiHeading);
                    document.add(buildKpiGrid(kpis));
                }

                // Charts & Visuals Section (2 charts per page cleanly after KPI page, or packed without splitting)
                if (!visuals.isEmpty()) {
                    if (!kpis.isEmpty()) {
                        document.newPage();
                    }
                    Paragraph vizHeading = new Paragraph("ANALYTICS & VISUALIZATIONS  (" + visuals.size() + " Widgets)", F_SECTION);
                    vizHeading.setSpacingBefore(2);
                    vizHeading.setSpacingAfter(10);
                    document.add(vizHeading);

                    int chartsOnCurrentPage = 0;
                    for (int i = 0; i < visuals.size(); i++) {
                        WidgetReportItem item = visuals.get(i);
                        boolean isTable = item.widget().getWidgetType() == WidgetType.TABLE;

                        if (chartsOnCurrentPage >= 2 || (isTable && chartsOnCurrentPage > 0)) {
                            document.newPage();
                            chartsOnCurrentPage = 0;
                        }

                        if (isTable) {
                            document.add(buildTableWidget(item));
                            document.add(Chunk.NEWLINE);
                            chartsOnCurrentPage = 2; // tables take their own full page width/height
                        } else {
                            float chartHeight = 205f;
                            document.add(buildChartCard(writer, item, pageSize.getWidth() - 64f, chartHeight));
                            Paragraph spacer = new Paragraph(" ");
                            spacer.setLeading(12f);
                            document.add(spacer);
                            chartsOnCurrentPage++;
                        }
                    }
                }
            }

            document.close();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate dashboard PDF report", ex);
        }

        recordAudit(dashboard, userId);
        String filename = toSafeSlug(dashboard.getName()) + "-dashboard-report.pdf";
        return new ExportService.ExportFile(filename, out.toByteArray());
    }

    private PdfPTable buildHeaderBanner(
            Dashboard dashboard,
            String datasetLabel,
            String activeFilters,
            String dateRange,
            String generatedAt) {

        PdfPTable banner = new PdfPTable(1);
        banner.setWidthPercentage(100);
        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(NAVY);
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setPadding(18);
        cell.setPaddingBottom(16);

        Paragraph brand = new Paragraph("INSIGHTFORGE  •  DYNAMIC ANALYTICS REPORT", F_BRAND);
        brand.setSpacingAfter(4);
        cell.addElement(brand);

        Paragraph title = new Paragraph(dashboard.getName(), F_TITLE);
        title.setSpacingAfter(4);
        cell.addElement(title);

        if (dashboard.getDescription() != null && !dashboard.getDescription().isBlank()) {
            Paragraph desc = new Paragraph(dashboard.getDescription(), F_SUB);
            desc.setSpacingAfter(8);
            cell.addElement(desc);
        }

        String metaLine = "Dataset: " + datasetLabel
                + "   |   Date Range: " + dateRange
                + "   |   Generated: " + generatedAt;
        Paragraph meta = new Paragraph(metaLine, F_SUB);
        meta.setSpacingAfter(2);
        cell.addElement(meta);

        Paragraph filterLine = new Paragraph("Active Filters: " + activeFilters, F_SUB);
        cell.addElement(filterLine);

        banner.addCell(cell);
        return banner;
    }

    private PdfPTable buildKpiGrid(List<WidgetReportItem> kpis) {
        int cols = Math.min(4, Math.max(1, kpis.size()));
        PdfPTable grid = new PdfPTable(cols);
        grid.setWidthPercentage(100);
        grid.setSpacingAfter(12);

        for (int i = 0; i < kpis.size(); i++) {
            WidgetReportItem item = kpis.get(i);
            MetricExplanationDto exp = item.result().explanation();
            Color accent = PALETTE[i % PALETTE.length];

            PdfPCell card = new PdfPCell();
            card.setBackgroundColor(SURFACE);
            card.setBorderColor(CARD_BORDER);
            card.setBorderWidth(0.75f);
            card.setBorderColorTop(accent);
            card.setBorderWidthTop(3f);
            card.setPadding(12);
            card.setMinimumHeight(74f);

            Paragraph lbl = new Paragraph(item.widget().getTitle().toUpperCase(Locale.ROOT), F_KPI_LBL);
            lbl.setSpacingAfter(6);
            card.addElement(lbl);

            Paragraph val = new Paragraph(formatVal(item.result().totalOrSummaryValue()), F_KPI_VAL);
            val.setSpacingAfter(4);
            card.addElement(val);

            String calc = exp != null ? exp.aggregationType().name() + "(" + exp.metricField() + ")" : "";
            card.addElement(new Paragraph(calc, F_KPI_META));
            grid.addCell(card);
        }

        int rem = kpis.size() % cols;
        if (rem != 0) {
            for (int i = 0; i < cols - rem; i++) {
                PdfPCell empty = new PdfPCell();
                empty.setBorder(Rectangle.NO_BORDER);
                grid.addCell(empty);
            }
        }
        return grid;
    }

    private PdfPTable buildTableWidget(WidgetReportItem item) {
        PdfPTable wrapper = new PdfPTable(1);
        wrapper.setWidthPercentage(100);
        wrapper.setKeepTogether(false);

        PdfPCell headerCell = new PdfPCell();
        headerCell.setBorderColor(CARD_BORDER);
        headerCell.setBackgroundColor(SURFACE);
        headerCell.setPadding(10);
        headerCell.addElement(new Paragraph(item.widget().getTitle(), F_CARD_T));
        MetricExplanationDto exp = item.result().explanation();
        String sub = exp != null
                ? exp.aggregationType().name() + "(" + exp.metricField() + ")"
                + (exp.groupByField() != null ? " grouped by " + exp.groupByField() : "")
                + "  •  Dataset: " + exp.datasetName()
                : "";
        headerCell.addElement(new Paragraph(sub, F_SMALL));
        wrapper.addCell(headerCell);

        PdfPTable dataTable = new PdfPTable(new float[]{3f, 1.5f});
        dataTable.setWidthPercentage(100);
        dataTable.setHeaderRows(1);

        PdfPCell h1 = new PdfPCell(new Phrase(exp != null && exp.groupByField() != null ? exp.groupByField() : "Category", F_TH));
        h1.setBackgroundColor(NAVY);
        h1.setPadding(7);
        PdfPCell h2 = new PdfPCell(new Phrase(exp != null ? exp.aggregationType().name() + "(" + exp.metricField() + ")" : "Value", F_TH));
        h2.setBackgroundColor(NAVY);
        h2.setHorizontalAlignment(Element.ALIGN_RIGHT);
        h2.setPadding(7);
        dataTable.addCell(h1);
        dataTable.addCell(h2);

        List<MetricDataPointDto> series = item.result().series();
        if (series == null || series.isEmpty()) {
            PdfPCell none = new PdfPCell(new Phrase("No matching records for active filters.", F_BODY));
            none.setColspan(2);
            none.setPadding(14);
            none.setHorizontalAlignment(Element.ALIGN_CENTER);
            dataTable.addCell(none);
        } else {
            int maxRows = Math.min(series.size(), 50);
            for (int r = 0; r < maxRows; r++) {
                MetricDataPointDto pt = series.get(r);
                Color bg = (r % 2 == 0) ? Color.WHITE : SURFACE;
                PdfPCell c1 = new PdfPCell(new Phrase(safeLabel(pt.label()), F_BODY));
                c1.setBackgroundColor(bg);
                c1.setBorderColor(GRID_LINE);
                c1.setPadding(6);
                PdfPCell c2 = new PdfPCell(new Phrase(formatVal(pt.value()), F_BODY));
                c2.setBackgroundColor(bg);
                c2.setBorderColor(GRID_LINE);
                c2.setHorizontalAlignment(Element.ALIGN_RIGHT);
                c2.setPadding(6);
                dataTable.addCell(c1);
                dataTable.addCell(c2);
            }
        }

        PdfPCell tableHolder = new PdfPCell(dataTable);
        tableHolder.setBorderColor(CARD_BORDER);
        tableHolder.setPadding(0);
        wrapper.addCell(tableHolder);
        return wrapper;
    }

    private PdfPTable buildChartCard(PdfWriter writer, WidgetReportItem item, float widthPt, float heightPt) {
        PdfPTable card = new PdfPTable(1);
        card.setWidthPercentage(100);
        card.setKeepTogether(true);

        PdfPCell cell = new PdfPCell();
        cell.setBorderColor(CARD_BORDER);
        cell.setBorderWidth(0.75f);
        cell.setBackgroundColor(Color.WHITE);
        cell.setPadding(8);

        PdfContentByte cb = writer.getDirectContent();
        PdfTemplate template = cb.createTemplate(widthPt - 16f, heightPt);
        drawChartVector(template, item, widthPt - 16f, heightPt);

        Image img = null;
        try {
            img = Image.getInstance(template);
        } catch (BadElementException e) {
            throw new IllegalStateException("Failed to embed vector chart", e);
        }
        cell.addElement(img);
        card.addCell(cell);
        return card;
    }

    private void drawChartVector(PdfTemplate cb, WidgetReportItem item, float w, float h) {
        BaseFont bfBold;
        BaseFont bfReg;
        try {
            bfBold = BaseFont.createFont(BaseFont.HELVETICA_BOLD, BaseFont.WINANSI, BaseFont.NOT_EMBEDDED);
            bfReg = BaseFont.createFont(BaseFont.HELVETICA, BaseFont.WINANSI, BaseFont.NOT_EMBEDDED);
        } catch (Exception e) {
            throw new IllegalStateException("Cannot load PDF font", e);
        }

        // Card Title & Subtitle
        MetricExplanationDto exp = item.result().explanation();
        cb.beginText();
        cb.setFontAndSize(bfBold, 11);
        cb.setColorFill(NAVY);
        cb.setTextMatrix(10, h - 18);
        cb.showText(truncate(item.widget().getTitle(), 72));
        cb.endText();

        String meta = item.widget().getWidgetType().name()
                + (exp != null ? "  •  " + exp.aggregationType().name() + "(" + exp.metricField() + ")"
                + (exp.groupByField() != null ? " by " + exp.groupByField() : "")
                + "  •  Dataset: " + exp.datasetName()
                + "  •  Total: " + formatVal(item.result().totalOrSummaryValue()) : "");
        cb.beginText();
        cb.setFontAndSize(bfReg, 7.5f);
        cb.setColorFill(TEXT_MUTED);
        cb.setTextMatrix(10, h - 30);
        cb.showText(truncate(meta, 120));
        cb.endText();

        List<MetricDataPointDto> series = item.result().series();
        if (series == null || series.isEmpty()) {
            cb.beginText();
            cb.setFontAndSize(bfReg, 9.5f);
            cb.setColorFill(TEXT_MUTED);
            cb.setTextMatrix(w / 2f - 85f, h / 2f - 6f);
            cb.showText("No matching data for active filters.");
            cb.endText();
            return;
        }

        float plotLeft = 56f;
        float plotRight = w - 18f;
        float plotBottom = 34f;
        float plotTop = h - 46f;
        float plotW = plotRight - plotLeft;
        float plotH = plotTop - plotBottom;

        WidgetType type = item.widget().getWidgetType();
        if (type == WidgetType.PIE || type == WidgetType.DONUT) {
            drawPieOrDonut(cb, series, type == WidgetType.DONUT, item.result().totalOrSummaryValue(), w, plotBottom, plotTop, bfBold, bfReg);
        } else if (type == WidgetType.HORIZONTAL_BAR) {
            drawHorizontalBars(cb, series, 140f, plotRight - 42f, plotBottom, plotTop, bfReg);
        } else if (type == WidgetType.LINE || type == WidgetType.AREA) {
            drawLineOrArea(cb, series, type == WidgetType.AREA, plotLeft, plotBottom, plotW, plotH, bfReg);
        } else {
            drawVerticalBars(cb, series, plotLeft, plotBottom, plotW, plotH, bfReg);
        }
    }

    private void drawVerticalBars(PdfTemplate cb, List<MetricDataPointDto> raw, float left, float bottom, float w, float h, BaseFont bf) {
        List<MetricDataPointDto> data = raw.size() > 14 ? raw.subList(0, 14) : raw;
        double max = data.stream().mapToDouble(p -> Math.max(0, p.value().doubleValue())).max().orElse(1.0);
        if (max <= 0) max = 1.0;

        drawYGrid(cb, left, bottom, w, h, max, bf);

        int n = data.size();
        float slot = w / n;
        float barW = Math.min(44f, slot * 0.62f);

        for (int i = 0; i < n; i++) {
            double val = Math.max(0, data.get(i).value().doubleValue());
            float bh = (float) ((val / max) * h);
            float bx = left + i * slot + (slot - barW) / 2f;

            cb.setColorFill(PALETTE[i % PALETTE.length]);
            cb.rectangle(bx, bottom, barW, Math.max(1f, bh));
            cb.fill();

            // Value label on top
            cb.beginText();
            cb.setFontAndSize(bf, 6.5f);
            cb.setColorFill(TEXT_DARK);
            cb.showTextAligned(Element.ALIGN_CENTER, formatCompact(val), bx + barW / 2f, bottom + bh + 3f, 0);
            cb.endText();

            // X label
            cb.beginText();
            cb.setFontAndSize(bf, 6.5f);
            cb.setColorFill(TEXT_MUTED);
            cb.showTextAligned(Element.ALIGN_CENTER, truncate(safeLabel(data.get(i).label()), 11), bx + barW / 2f, bottom - 11f, 0);
            cb.endText();
        }
    }

    private void drawHorizontalBars(PdfTemplate cb, List<MetricDataPointDto> raw, float left, float right, float bottom, float top, BaseFont bf) {
        List<MetricDataPointDto> data = raw.size() > 8 ? raw.subList(0, 8) : raw;
        double max = data.stream().mapToDouble(p -> Math.max(0, p.value().doubleValue())).max().orElse(1.0);
        if (max <= 0) max = 1.0;

        float availW = right - left;
        float availH = top - bottom;
        int n = data.size();
        float slot = availH / n;
        float barH = Math.min(16f, slot * 0.62f);

        for (int i = 0; i < n; i++) {
            double val = Math.max(0, data.get(i).value().doubleValue());
            float bw = (float) ((val / max) * availW);
            float by = top - (i + 1) * slot + (slot - barH) / 2f;

            // Label
            cb.beginText();
            cb.setFontAndSize(bf, 7.5f);
            cb.setColorFill(TEXT_DARK);
            cb.showTextAligned(Element.ALIGN_RIGHT, truncate(safeLabel(data.get(i).label()), 24), left - 8f, by + barH / 2f - 2.5f, 0);
            cb.endText();

            // Track
            cb.setColorFill(new Color(241, 245, 249));
            cb.rectangle(left, by, availW, barH);
            cb.fill();

            // Bar
            cb.setColorFill(PALETTE[i % PALETTE.length]);
            cb.rectangle(left, by, Math.max(1.5f, bw), barH);
            cb.fill();

            // Value
            cb.beginText();
            cb.setFontAndSize(bf, 7f);
            cb.setColorFill(TEXT_DARK);
            cb.showTextAligned(Element.ALIGN_LEFT, formatVal(data.get(i).value()), left + Math.max(1.5f, bw) + 5f, by + barH / 2f - 2.5f, 0);
            cb.endText();
        }
    }

    private void drawLineOrArea(PdfTemplate cb, List<MetricDataPointDto> data, boolean isArea, float left, float bottom, float w, float h, BaseFont bf) {
        double max = data.stream().mapToDouble(p -> Math.max(0, p.value().doubleValue())).max().orElse(1.0);
        if (max <= 0) max = 1.0;
        drawYGrid(cb, left, bottom, w, h, max, bf);

        int n = data.size();
        float stepX = n <= 1 ? 0 : w / (n - 1);

        if (isArea && n > 1) {
            cb.saveState();
            PdfGState gs = new PdfGState();
            gs.setFillOpacity(0.18f);
            cb.setGState(gs);
            cb.setColorFill(INDIGO);
            cb.moveTo(left, bottom);
            for (int i = 0; i < n; i++) {
                float x = left + i * stepX;
                float y = bottom + (float) ((Math.max(0, data.get(i).value().doubleValue()) / max) * h);
                cb.lineTo(x, y);
            }
            cb.lineTo(left + (n - 1) * stepX, bottom);
            cb.closePath();
            cb.fill();
            cb.restoreState();
        }

        cb.setColorStroke(INDIGO);
        cb.setLineWidth(1.6f);
        for (int i = 0; i < n; i++) {
            float x = left + (n == 1 ? w / 2f : i * stepX);
            float y = bottom + (float) ((Math.max(0, data.get(i).value().doubleValue()) / max) * h);
            if (i == 0) cb.moveTo(x, y);
            else cb.lineTo(x, y);
        }
        cb.stroke();

        // Sparse labels so long date trends stay readable
        int labelStride = Math.max(1, n / 8);
        for (int i = 0; i < n; i++) {
            float x = left + (n == 1 ? w / 2f : i * stepX);
            float y = bottom + (float) ((Math.max(0, data.get(i).value().doubleValue()) / max) * h);
            if (n <= 40) {
                cb.setColorFill(Color.WHITE);
                cb.circle(x, y, 2.2f);
                cb.fill();
                cb.setColorStroke(INDIGO);
                cb.setLineWidth(1f);
                cb.circle(x, y, 2.2f);
                cb.stroke();
            }
            if (i % labelStride == 0 || i == n - 1) {
                cb.beginText();
                cb.setFontAndSize(bf, 6.5f);
                cb.setColorFill(TEXT_MUTED);
                cb.showTextAligned(Element.ALIGN_CENTER, truncate(safeLabel(data.get(i).label()), 10), x, bottom - 11f, 0);
                cb.endText();
            }
        }
    }

    private void drawPieOrDonut(PdfTemplate cb, List<MetricDataPointDto> raw, boolean isDonut, BigDecimal totalDisplay, float w, float bottom, float top, BaseFont bfBold, BaseFont bfReg) {
        List<MetricDataPointDto> data = raw.size() > 8 ? raw.subList(0, 8) : raw;
        double sum = data.stream().mapToDouble(p -> Math.max(0, p.value().doubleValue())).sum();
        if (sum <= 0) sum = 1.0;

        float r = Math.min((top - bottom) / 2f - 4f, 68f);
        float cx = 140f;
        float cy = (bottom + top) / 2f;

        double startAngle = 90.0;
        for (int i = 0; i < data.size(); i++) {
            double val = Math.max(0, data.get(i).value().doubleValue());
            double extent = -(val / sum) * 360.0;
            cb.setColorFill(PALETTE[i % PALETTE.length]);
            drawWedge(cb, cx, cy, r, startAngle, extent);
            startAngle += extent;
        }

        if (isDonut) {
            cb.setColorFill(Color.WHITE);
            cb.circle(cx, cy, r * 0.56f);
            cb.fill();

            cb.beginText();
            cb.setFontAndSize(bfReg, 6.5f);
            cb.setColorFill(TEXT_MUTED);
            cb.showTextAligned(Element.ALIGN_CENTER, "TOTAL", cx, cy + 5f, 0);
            cb.endText();

            cb.beginText();
            cb.setFontAndSize(bfBold, 10f);
            cb.setColorFill(NAVY);
            cb.showTextAligned(Element.ALIGN_CENTER, formatCompact(totalDisplay != null ? totalDisplay.doubleValue() : sum), cx, cy - 7f, 0);
            cb.endText();
        }

        // Right-side legend table with values & percentages
        float lx = 260f;
        float ly = top - 16f;
        cb.beginText();
        cb.setFontAndSize(bfBold, 7.5f);
        cb.setColorFill(TEXT_MUTED);
        cb.setTextMatrix(lx, ly);
        cb.showText("CATEGORY");
        cb.showTextAligned(Element.ALIGN_RIGHT, "VALUE", w - 95f, ly, 0);
        cb.showTextAligned(Element.ALIGN_RIGHT, "SHARE", w - 32f, ly, 0);
        cb.endText();

        cb.setColorStroke(GRID_LINE);
        cb.setLineWidth(0.5f);
        cb.moveTo(lx, ly - 4f);
        cb.lineTo(w - 30f, ly - 4f);
        cb.stroke();

        float rowY = ly - 17f;
        for (int i = 0; i < data.size(); i++) {
            double val = Math.max(0, data.get(i).value().doubleValue());
            String pct = DEC_FMT.format((val / sum) * 100.0) + "%";

            cb.setColorFill(PALETTE[i % PALETTE.length]);
            cb.rectangle(lx, rowY - 1f, 8f, 8f);
            cb.fill();

            cb.beginText();
            cb.setFontAndSize(bfReg, 8f);
            cb.setColorFill(TEXT_DARK);
            cb.setTextMatrix(lx + 14f, rowY);
            cb.showText(truncate(safeLabel(data.get(i).label()), 34));
            cb.showTextAligned(Element.ALIGN_RIGHT, formatVal(data.get(i).value()), w - 95f, rowY, 0);
            cb.setColorFill(TEXT_MUTED);
            cb.showTextAligned(Element.ALIGN_RIGHT, pct, w - 32f, rowY, 0);
            cb.endText();

            rowY -= 15.5f;
        }
    }

    private void drawWedge(PdfTemplate cb, float cx, float cy, float r, double startDeg, double extentDeg) {
        int steps = Math.max(6, (int) Math.ceil(Math.abs(extentDeg) / 5.0));
        cb.moveTo(cx, cy);
        for (int s = 0; s <= steps; s++) {
            double rad = Math.toRadians(startDeg + (extentDeg * s / steps));
            cb.lineTo(cx + (float) (r * Math.cos(rad)), cy + (float) (r * Math.sin(rad)));
        }
        cb.closePath();
        cb.fill();
    }

    private void drawYGrid(PdfTemplate cb, float left, float bottom, float w, float h, double max, BaseFont bf) {
        int ticks = 4;
        for (int i = 0; i <= ticks; i++) {
            float y = bottom + (h * i / ticks);
            cb.setColorStroke(GRID_LINE);
            cb.setLineWidth(0.5f);
            cb.moveTo(left, y);
            cb.lineTo(left + w, y);
            cb.stroke();

            double tv = (max * i) / ticks;
            cb.beginText();
            cb.setFontAndSize(bf, 6.5f);
            cb.setColorFill(TEXT_MUTED);
            cb.showTextAligned(Element.ALIGN_RIGHT, formatCompact(tv), left - 6f, y - 2.2f, 0);
            cb.endText();
        }
    }

    private void recordAudit(Dashboard dashboard, Long userId) {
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
                "Exported dashboard '" + dashboard.getName() + "' as PDF"
        );
    }

    private String summarizeFilters(MetricExecutionRequest req) {
        List<String> parts = new ArrayList<>();
        for (var f : req.runtimeFilters()) {
            parts.add(f.field() + " " + f.operator().name() + " " + String.join(", ", f.resolvedValues()));
        }
        return parts.isEmpty() ? "None (All records)" : String.join("; ", parts);
    }

    private String summarizeDateRange(MetricExecutionRequest req) {
        if (req.dateField() != null && (req.dateFrom() != null || req.dateTo() != null)) {
            return req.dateField()
                    + (req.dateFrom() != null ? " from " + req.dateFrom() : "")
                    + (req.dateTo() != null ? " to " + req.dateTo() : "");
        }
        return "All dates";
    }

    private String formatVal(BigDecimal val) {
        if (val == null) return "0";
        double d = val.doubleValue();
        if (Math.abs(d - Math.rint(d)) < 1e-6) {
            return INT_FMT.format(Math.rint(d));
        }
        return DEC_FMT.format(d);
    }

    private String formatCompact(double val) {
        double abs = Math.abs(val);
        if (abs >= 1_000_000) return String.format(Locale.US, "%.1fM", val / 1_000_000.0);
        if (abs >= 10_000) return String.format(Locale.US, "%.1fK", val / 1_000.0);
        if (Math.abs(val - Math.rint(val)) < 1e-6) return INT_FMT.format(Math.rint(val));
        return DEC_FMT.format(val);
    }

    private String safeLabel(String s) {
        return (s == null || s.isBlank()) ? "(Blank)" : s;
    }

    private String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max - 1) + "...";
    }

    private String toSafeSlug(String input) {
        String slug = input.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        return slug.isEmpty() ? "dashboard" : slug;
    }

    private static class FooterPageEvent extends PdfPageEventHelper {
        private final String title;
        private final String generatedAt;

        FooterPageEvent(String title, String generatedAt) {
            this.title = title;
            this.generatedAt = generatedAt;
        }

        @Override
        public void onEndPage(PdfWriter writer, Document document) {
            PdfContentByte cb = writer.getDirectContent();
            try {
                BaseFont bf = BaseFont.createFont(BaseFont.HELVETICA, BaseFont.WINANSI, BaseFont.NOT_EMBEDDED);
                float y = document.bottom() - 16f;
                cb.setColorStroke(GRID_LINE);
                cb.setLineWidth(0.5f);
                cb.moveTo(document.left(), y + 9f);
                cb.lineTo(document.right(), y + 9f);
                cb.stroke();

                cb.beginText();
                cb.setFontAndSize(bf, 7.5f);
                cb.setColorFill(TEXT_MUTED);
                cb.showTextAligned(Element.ALIGN_LEFT,
                        "InsightForge BI Report  •  " + title + "  •  Generated " + generatedAt,
                        document.left(), y, 0);
                cb.showTextAligned(Element.ALIGN_RIGHT,
                        "Page " + writer.getPageNumber(),
                        document.right(), y, 0);
                cb.endText();
            } catch (Exception ignored) {
                // Footer failure should never fail the export itself
            }
        }
    }
}
