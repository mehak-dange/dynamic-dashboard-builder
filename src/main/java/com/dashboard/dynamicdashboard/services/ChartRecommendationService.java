package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.entities.DatasetColumn;
import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import org.springframework.stereotype.Service;

import java.util.Locale;

/**
 * Recommends suitable visualization types based on dataset schema, aggregation semantics,
 * and distinct category cardinality rather than defaulting everything to BAR.
 */
@Service
public class ChartRecommendationService {

    public record WidgetSize(int width, int height) {
    }

    public WidgetType recommendVisualization(
            AggregationType aggregationType,
            DatasetColumn metricColumn,
            DatasetColumn groupByColumn,
            long distinctGroupCount) {

        if (groupByColumn == null) {
            return WidgetType.KPI;
        }

        if (groupByColumn.isDateCompatible()) {
            return aggregationType == AggregationType.COUNT ? WidgetType.AREA : WidgetType.LINE;
        }

        if (distinctGroupCount <= 1) {
            return WidgetType.TABLE;
        }

        if (distinctGroupCount <= 5 && aggregationType == AggregationType.COUNT) {
            return WidgetType.DONUT;
        }

        if (distinctGroupCount <= 4 && aggregationType == AggregationType.SUM && metricColumn.isNumeric()) {
            return WidgetType.PIE;
        }

        if (distinctGroupCount > 7) {
            return WidgetType.HORIZONTAL_BAR;
        }

        return WidgetType.BAR;
    }

    public String explainRecommendation(
            WidgetType widgetType,
            AggregationType aggregationType,
            DatasetColumn groupByColumn,
            long distinctGroupCount) {

        if (groupByColumn == null) {
            return "Single aggregated value works best as a KPI card";
        }
        return switch (widgetType) {
            case KPI -> "Single summary value displayed as a KPI card";
            case DONUT -> "Compact proportional breakdown (" + distinctGroupCount + " categories) suits a Donut chart";
            case PIE -> "Small category composition (" + distinctGroupCount + " slices) suits a Pie chart";
            case LINE -> "Ordered date dimension (" + groupByColumn.getColumnName() + ") fits a Line trend chart";
            case AREA -> "Cumulative record volume over " + groupByColumn.getColumnName() + " fits an Area chart";
            case HORIZONTAL_BAR -> "Many category labels (" + distinctGroupCount + ") read more cleanly as Horizontal Bars";
            case BAR -> "Category comparison across " + distinctGroupCount + " groups suits a Bar chart";
            case TABLE -> "Detailed tabular breakdown for inspection";
        };
    }

    public WidgetSize defaultSizeFor(WidgetType type) {
        return switch (type) {
            case KPI -> new WidgetSize(3, 1);
            case DONUT, PIE -> new WidgetSize(4, 2);
            case TABLE -> new WidgetSize(12, 2);
            case BAR, HORIZONTAL_BAR, LINE, AREA -> new WidgetSize(6, 2);
        };
    }

    public boolean isLikelyIdentifierColumn(DatasetColumn column) {
        String norm = column.getNormalizedName().toLowerCase(Locale.ROOT);
        return norm.equals("id")
                || norm.endsWith("_id")
                || norm.startsWith("id_")
                || norm.contains("roll_no")
                || norm.contains("phone")
                || norm.contains("email")
                || norm.contains("postal")
                || norm.contains("zip");
    }
}
