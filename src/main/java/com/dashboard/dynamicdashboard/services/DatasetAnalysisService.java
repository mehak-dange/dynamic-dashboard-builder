package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.dto.DatasetAnalysisResponse;
import com.dashboard.dynamicdashboard.dto.DatasetColumnSummaryDto;
import com.dashboard.dynamicdashboard.dto.MetricSuggestionDto;
import com.dashboard.dynamicdashboard.entities.Dataset;
import com.dashboard.dynamicdashboard.entities.DatasetColumn;
import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.ColumnDataType;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import com.dashboard.dynamicdashboard.repositories.DatasetCellRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class DatasetAnalysisService {

    private final DatasetCellRepository cellRepository;
    private final ChartRecommendationService chartRecommendationService;

    public DatasetAnalysisService(
            DatasetCellRepository cellRepository,
            ChartRecommendationService chartRecommendationService) {
        this.cellRepository = cellRepository;
        this.chartRecommendationService = chartRecommendationService;
    }

    @Transactional(readOnly = true)
    public DatasetAnalysisResponse analyzeDataset(Dataset dataset) {
        List<DatasetColumnSummaryDto> columnSummary = dataset.getColumns().stream()
                .map(this::toColumnSummary)
                .toList();

        Map<Long, Long> distinctCounts = new HashMap<>();
        for (Object[] row : cellRepository.countDistinctValuesPerColumn(dataset.getId())) {
            Long colId = ((Number) row[0]).longValue();
            Long count = ((Number) row[1]).longValue();
            distinctCounts.put(colId, count);
        }

        List<MetricSuggestionDto> suggestedMetrics = generateMetricSuggestions(dataset, distinctCounts);

        return new DatasetAnalysisResponse(
                dataset.getId(),
                dataset.getName(),
                dataset.getRowCount(),
                dataset.getColumnCount(),
                columnSummary,
                suggestedMetrics
        );
    }

    private DatasetColumnSummaryDto toColumnSummary(DatasetColumn col) {
        return new DatasetColumnSummaryDto(
                col.getColumnName(),
                col.getNormalizedName(),
                col.getDataType(),
                col.isNullable(),
                col.isNumeric(),
                col.isCategorical(),
                col.isDateCompatible(),
                col.getDataType() == ColumnDataType.BOOLEAN
        );
    }

    private List<MetricSuggestionDto> generateMetricSuggestions(
            Dataset dataset,
            Map<Long, Long> distinctCounts) {

        List<DatasetColumn> columns = dataset.getColumns();
        int rowCount = Math.max(1, dataset.getRowCount());
        List<MetricSuggestionDto> suggestions = new ArrayList<>();

        List<DatasetColumn> numericMeasures = columns.stream()
                .filter(DatasetColumn::isNumeric)
                .filter(col -> !chartRecommendationService.isLikelyIdentifierColumn(col))
                .toList();

        List<DatasetColumn> categoricalDims = columns.stream()
                .filter(c -> c.isCategorical() && !c.isDateCompatible())
                .filter(col -> !chartRecommendationService.isLikelyIdentifierColumn(col))
                .filter(col -> {
                    long distinct = distinctCounts.getOrDefault(col.getId(), 0L);
                    return distinct >= 2 && distinct <= Math.max(25, (long) (rowCount * 0.75));
                })
                .toList();

        List<DatasetColumn> dateColumns = columns.stream()
                .filter(DatasetColumn::isDateCompatible)
                .filter(col -> distinctCounts.getOrDefault(col.getId(), 0L) >= 2)
                .toList();

        // 1. Primary KPIs (Count + key numeric measures)
        if (!columns.isEmpty()) {
            DatasetColumn countCol = columns.get(0);
            suggestions.add(new MetricSuggestionDto(
                    "Total Records",
                    "Count of all rows in " + dataset.getName(),
                    AggregationType.COUNT,
                    countCol.getNormalizedName(),
                    null,
                    WidgetType.KPI,
                    "Single KPI card showing total row count"
            ));
        }

        for (DatasetColumn numCol : numericMeasures.stream().limit(4).toList()) {
            String baseName = toTitleCase(numCol.getColumnName());
            boolean looksLikeRateOrScore = isAveragePreferred(numCol.getNormalizedName());

            AggregationType primaryAgg = looksLikeRateOrScore ? AggregationType.AVG : AggregationType.SUM;
            String prefix = looksLikeRateOrScore ? "Average " : "Total ";

            suggestions.add(new MetricSuggestionDto(
                    prefix + baseName,
                    (looksLikeRateOrScore ? "Average " : "Sum ") + "of " + numCol.getColumnName().toLowerCase(Locale.ROOT),
                    primaryAgg,
                    numCol.getNormalizedName(),
                    null,
                    WidgetType.KPI,
                    "Single KPI summary metric"
            ));
        }

        // 2. Categorical breakdowns (diverse DONUT / BAR / HORIZONTAL_BAR / PIE)
        for (DatasetColumn catCol : categoricalDims) {
            long distinct = distinctCounts.getOrDefault(catCol.getId(), 2L);
            WidgetType countViz = chartRecommendationService.recommendVisualization(
                    AggregationType.COUNT, catCol, catCol, distinct
            );
            suggestions.add(new MetricSuggestionDto(
                    "Records by " + toTitleCase(catCol.getColumnName()),
                    "Record count grouped by " + catCol.getColumnName().toLowerCase(Locale.ROOT),
                    AggregationType.COUNT,
                    catCol.getNormalizedName(),
                    catCol.getNormalizedName(),
                    countViz,
                    chartRecommendationService.explainRecommendation(countViz, AggregationType.COUNT, catCol, distinct)
            ));
        }

        // 3. Date-based trends (LINE & AREA)
        for (DatasetColumn dateCol : dateColumns) {
            long distinct = distinctCounts.getOrDefault(dateCol.getId(), 2L);
            suggestions.add(new MetricSuggestionDto(
                    "Record Volume Trend",
                    "Record volume over " + dateCol.getColumnName().toLowerCase(Locale.ROOT),
                    AggregationType.COUNT,
                    dateCol.getNormalizedName(),
                    dateCol.getNormalizedName(),
                    WidgetType.AREA,
                    chartRecommendationService.explainRecommendation(WidgetType.AREA, AggregationType.COUNT, dateCol, distinct)
            ));

            for (DatasetColumn numCol : numericMeasures.stream().limit(2).toList()) {
                AggregationType agg = isAveragePreferred(numCol.getNormalizedName())
                        ? AggregationType.AVG
                        : AggregationType.SUM;
                String baseName = toTitleCase(numCol.getColumnName());
                suggestions.add(new MetricSuggestionDto(
                        (agg == AggregationType.AVG ? "Average " : "") + baseName + " Over Time",
                        baseName + " trend by " + dateCol.getColumnName().toLowerCase(Locale.ROOT),
                        agg,
                        numCol.getNormalizedName(),
                        dateCol.getNormalizedName(),
                        WidgetType.LINE,
                        chartRecommendationService.explainRecommendation(WidgetType.LINE, agg, dateCol, distinct)
                ));
            }
        }

        // 4. Numeric measures grouped by categorical dimensions
        for (DatasetColumn numCol : numericMeasures.stream().limit(3).toList()) {
            String baseName = toTitleCase(numCol.getColumnName());
            AggregationType agg = isAveragePreferred(numCol.getNormalizedName())
                    ? AggregationType.AVG
                    : AggregationType.SUM;

            for (DatasetColumn catCol : categoricalDims.stream().limit(3).toList()) {
                long distinct = distinctCounts.getOrDefault(catCol.getId(), 2L);
                WidgetType viz = chartRecommendationService.recommendVisualization(agg, numCol, catCol, distinct);
                suggestions.add(new MetricSuggestionDto(
                        (agg == AggregationType.AVG ? "Average " : "") + baseName + " by " + toTitleCase(catCol.getColumnName()),
                        baseName + " broken down by " + catCol.getColumnName().toLowerCase(Locale.ROOT),
                        agg,
                        numCol.getNormalizedName(),
                        catCol.getNormalizedName(),
                        viz,
                        chartRecommendationService.explainRecommendation(viz, agg, catCol, distinct)
                ));
            }
        }

        // 5. Detailed TABLE view for top categorical dimension if available
        if (!categoricalDims.isEmpty() && !numericMeasures.isEmpty()) {
            DatasetColumn catCol = categoricalDims.get(0);
            DatasetColumn numCol = numericMeasures.get(0);
            suggestions.add(new MetricSuggestionDto(
                    toTitleCase(numCol.getColumnName()) + " Breakdown Table",
                    "Tabular summary of " + numCol.getColumnName().toLowerCase(Locale.ROOT)
                            + " by " + catCol.getColumnName().toLowerCase(Locale.ROOT),
                    AggregationType.SUM,
                    numCol.getNormalizedName(),
                    catCol.getNormalizedName(),
                    WidgetType.TABLE,
                    "Detailed tabular breakdown for exact numeric comparison"
            ));
        }

        // Deduplicate by (metricField, aggregationType, groupByField, widgetType) and limit
        Map<String, MetricSuggestionDto> deduped = new LinkedHashMap<>();
        for (MetricSuggestionDto s : suggestions) {
            String key = s.metricField() + ":" + s.aggregationType() + ":" + s.groupByField() + ":" + s.suggestedVisualization();
            deduped.putIfAbsent(key, s);
        }
        return deduped.values().stream().limit(18).toList();
    }

    private boolean isAveragePreferred(String normalizedName) {
        String lower = normalizedName.toLowerCase(Locale.ROOT);
        return lower.contains("score")
                || lower.contains("rate")
                || lower.contains("avg")
                || lower.contains("average")
                || lower.contains("percent")
                || lower.contains("pct")
                || lower.contains("attendance")
                || lower.contains("gpa")
                || lower.contains("rating")
                || lower.contains("age")
                || lower.contains("price")
                || lower.contains("margin");
    }

    private String toTitleCase(String input) {
        if (input == null || input.isBlank()) {
            return "";
        }
        String[] words = input.toLowerCase(Locale.ROOT).split("[_\\s]+");
        StringBuilder result = new StringBuilder();
        for (String word : words) {
            if (!word.isEmpty()) {
                result.append(Character.toUpperCase(word.charAt(0)))
                        .append(word.substring(1))
                        .append(' ');
            }
        }
        return result.toString().trim();
    }
}
