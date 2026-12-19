package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.entities.DatasetColumn;
import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.ColumnDataType;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ChartRecommendationServiceTest {

    private final ChartRecommendationService service = new ChartRecommendationService();

    @Test
    void recommendsAppropriateChartsAcrossDatasetDimensions() {
        DatasetColumn numericCol = col("exam_score", ColumnDataType.NUMERIC, true, false, false);
        DatasetColumn dateCol = col("enrollment_date", ColumnDataType.DATE, false, true, true);
        DatasetColumn lowCat = col("learning_mode", ColumnDataType.CATEGORICAL, false, true, false);
        DatasetColumn medCat = col("department", ColumnDataType.CATEGORICAL, false, true, false);
        DatasetColumn highCat = col("city", ColumnDataType.CATEGORICAL, false, true, false);

        assertThat(service.recommendVisualization(AggregationType.AVG, numericCol, null, 0))
                .isEqualTo(WidgetType.KPI);

        assertThat(service.recommendVisualization(AggregationType.AVG, numericCol, dateCol, 6))
                .isEqualTo(WidgetType.LINE);

        assertThat(service.recommendVisualization(AggregationType.COUNT, dateCol, dateCol, 6))
                .isEqualTo(WidgetType.AREA);

        assertThat(service.recommendVisualization(AggregationType.COUNT, lowCat, lowCat, 3))
                .isEqualTo(WidgetType.DONUT);

        assertThat(service.recommendVisualization(AggregationType.AVG, numericCol, medCat, 6))
                .isEqualTo(WidgetType.BAR);

        assertThat(service.recommendVisualization(AggregationType.AVG, numericCol, highCat, 12))
                .isEqualTo(WidgetType.HORIZONTAL_BAR);

        assertThat(service.recommendVisualization(AggregationType.SUM, numericCol, lowCat, 1))
                .isEqualTo(WidgetType.TABLE);
    }

    @Test
    void identifiesIdentifierColumnsToAvoidBogusNumericAggregations() {
        DatasetColumn idCol = col("student_id", ColumnDataType.NUMERIC, true, false, false);
        DatasetColumn scoreCol = col("overall_score", ColumnDataType.NUMERIC, true, false, false);

        assertThat(service.isLikelyIdentifierColumn(idCol)).isTrue();
        assertThat(service.isLikelyIdentifierColumn(scoreCol)).isFalse();
    }

    private DatasetColumn col(
            String norm,
            ColumnDataType type,
            boolean numeric,
            boolean categorical,
            boolean dateCompatible) {
        DatasetColumn c = new DatasetColumn();
        c.setColumnName(norm);
        c.setNormalizedName(norm);
        c.setDataType(type);
        c.setNumeric(numeric);
        c.setCategorical(categorical);
        c.setDateCompatible(dateCompatible);
        return c;
    }
}
