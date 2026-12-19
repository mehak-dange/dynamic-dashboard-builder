package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.config.CacheConfig;
import com.dashboard.dynamicdashboard.dto.MetricDataPointDto;
import com.dashboard.dynamicdashboard.dto.MetricExplanationDto;
import com.dashboard.dynamicdashboard.dto.MetricResultResponse;
import com.dashboard.dynamicdashboard.entities.DatasetCell;
import com.dashboard.dynamicdashboard.entities.DatasetColumn;
import com.dashboard.dynamicdashboard.entities.DatasetRow;
import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.ColumnDataType;
import com.dashboard.dynamicdashboard.enums.FilterOperator;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Tuple;
import jakarta.persistence.criteria.*;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Executes dynamic, type-safe JPA CriteriaBuilder queries against normalized dataset cells.
 * Separated from {@link MetricService} so Spring AOP @Cacheable proxy interception always triggers.
 */
@Service
public class MetricQueryExecutor {

    private final EntityManager entityManager;

    public MetricQueryExecutor(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    public record ValidatedFilter(
            DatasetColumn column,
            FilterOperator operator,
            String rawValue,
            List<String> rawValues,
            BigDecimal numericValue,
            List<BigDecimal> numericValues,
            LocalDate dateValue,
            List<LocalDate> dateValues,
            Boolean booleanValue,
            List<Boolean> booleanValues
    ) {
    }

    public record ValidatedMetricQuery(
            Long metricId,
            String metricName,
            Long datasetId,
            String datasetName,
            DatasetColumn metricColumn,
            AggregationType aggregationType,
            DatasetColumn groupByColumn,
            List<ValidatedFilter> filters,
            DatasetColumn dateColumn,
            LocalDate dateFrom,
            LocalDate dateTo,
            List<String> appliedFilterDescriptions,
            String dateRangeSummary,
            String safeQuerySummary
    ) {
    }

    @Transactional(readOnly = true)
    @Cacheable(value = CacheConfig.METRIC_RESULTS_CACHE, key = "#cacheKey")
    public MetricResultResponse executeCriteriaQuery(String cacheKey, ValidatedMetricQuery query) {
        long startNanos = System.nanoTime();

        CriteriaBuilder cb = entityManager.getCriteriaBuilder();
        CriteriaQuery<Tuple> cq = cb.createTupleQuery();
        Root<DatasetRow> rowRoot = cq.from(DatasetRow.class);

        List<Predicate> predicates = new ArrayList<>();
        predicates.add(cb.equal(rowRoot.get("dataset").get("id"), query.datasetId()));

        Join<DatasetRow, DatasetCell> metricCell = rowRoot.join("cells", JoinType.INNER);
        predicates.add(cb.equal(metricCell.get("column").get("id"), query.metricColumn().getId()));

        Expression<? extends Number> aggExpression = buildAggregationExpression(
                cb,
                metricCell,
                query.aggregationType(),
                predicates
        );

        appendFilterAndDatePredicates(cb, rowRoot, predicates, query.filters(), query.dateColumn(), query.dateFrom(), query.dateTo());

        List<MetricDataPointDto> series = new ArrayList<>();
        BigDecimal summaryValue;

        if (query.groupByColumn() != null) {
            Join<DatasetRow, DatasetCell> groupCell = rowRoot.join("cells", JoinType.INNER);
            predicates.add(cb.equal(groupCell.get("column").get("id"), query.groupByColumn().getId()));

            Path<String> groupLabelPath = groupCell.get("textValue");
            if (query.aggregationType() == AggregationType.AVG) {
                Path<BigDecimal> numericPath = metricCell.get("numericValue");
                Expression<BigDecimal> sumExpr = cb.sum(numericPath);
                Expression<Long> countExpr = cb.count(numericPath);
                cq.multiselect(
                        groupLabelPath.alias("label"),
                        aggExpression.alias("val"),
                        sumExpr.alias("sumVal"),
                        countExpr.alias("cntVal")
                );
            } else {
                cq.multiselect(groupLabelPath.alias("label"), aggExpression.alias("val"));
            }

            cq.where(predicates.toArray(Predicate[]::new));
            cq.groupBy(groupLabelPath);

            if (query.groupByColumn().isDateCompatible()) {
                cq.orderBy(cb.asc(groupLabelPath));
            } else {
                cq.orderBy(cb.desc(aggExpression));
            }

            List<Tuple> tuples = entityManager.createQuery(cq).getResultList();
            BigDecimal weightedSum = BigDecimal.ZERO;
            long weightedCount = 0L;

            for (Tuple tuple : tuples) {
                String rawLabel = tuple.get("label", String.class);
                String label = (rawLabel == null || rawLabel.isBlank()) ? "(Blank)" : rawLabel;
                Number rawNumber = tuple.get("val", Number.class);
                series.add(new MetricDataPointDto(label, normalizeNumber(rawNumber)));

                if (query.aggregationType() == AggregationType.AVG) {
                    BigDecimal grpSum = tuple.get("sumVal", BigDecimal.class);
                    Long grpCount = tuple.get("cntVal", Long.class);
                    if (grpSum != null && grpCount != null) {
                        weightedSum = weightedSum.add(grpSum);
                        weightedCount += grpCount;
                    }
                }
            }

            if (query.aggregationType() == AggregationType.AVG) {
                summaryValue = weightedCount == 0
                        ? BigDecimal.ZERO
                        : weightedSum.divide(BigDecimal.valueOf(weightedCount), 2, RoundingMode.HALF_UP);
            } else if (query.aggregationType() == AggregationType.COUNT_DISTINCT) {
                summaryValue = executeUngroupedScalar(query);
            } else {
                summaryValue = computeSeriesSummary(series, query.aggregationType());
            }
        } else {
            cq.multiselect(aggExpression.alias("val"));
            cq.where(predicates.toArray(Predicate[]::new));

            Tuple single = entityManager.createQuery(cq).getSingleResult();
            Number rawNumber = single.get("val", Number.class);
            summaryValue = normalizeNumber(rawNumber);
            series.add(new MetricDataPointDto(query.metricName(), summaryValue));
        }

        long elapsedMs = Math.max(1L, (System.nanoTime() - startNanos) / 1_000_000L);
        LocalDateTime calculatedAt = LocalDateTime.now();

        MetricExplanationDto explanation = new MetricExplanationDto(
                query.metricName(),
                query.datasetName(),
                query.metricColumn().getNormalizedName(),
                query.aggregationType(),
                query.groupByColumn() == null ? null : query.groupByColumn().getNormalizedName(),
                query.appliedFilterDescriptions(),
                query.dateRangeSummary(),
                query.safeQuerySummary(),
                calculatedAt
        );

        return new MetricResultResponse(
                query.metricId(),
                query.metricName(),
                summaryValue,
                series,
                explanation,
                false,
                elapsedMs,
                calculatedAt
        );
    }

    /**
     * Finds row IDs matching a validated set of dashboard filters using CriteriaBuilder.
     * Used to populate cascading filter dropdown options and bounds accurately.
     */
    @Transactional(readOnly = true)
    public List<Long> findMatchingRowIds(
            Long datasetId,
            List<ValidatedFilter> filters,
            DatasetColumn dateColumn,
            LocalDate dateFrom,
            LocalDate dateTo) {

        CriteriaBuilder cb = entityManager.getCriteriaBuilder();
        CriteriaQuery<Long> cq = cb.createQuery(Long.class);
        Root<DatasetRow> rowRoot = cq.from(DatasetRow.class);

        List<Predicate> predicates = new ArrayList<>();
        predicates.add(cb.equal(rowRoot.get("dataset").get("id"), datasetId));
        appendFilterAndDatePredicates(cb, rowRoot, predicates, filters, dateColumn, dateFrom, dateTo);

        cq.select(rowRoot.get("id")).where(predicates.toArray(Predicate[]::new));
        return entityManager.createQuery(cq).getResultList();
    }

    private BigDecimal executeUngroupedScalar(ValidatedMetricQuery query) {
        CriteriaBuilder cb = entityManager.getCriteriaBuilder();
        CriteriaQuery<Tuple> cq = cb.createTupleQuery();
        Root<DatasetRow> rowRoot = cq.from(DatasetRow.class);

        List<Predicate> predicates = new ArrayList<>();
        predicates.add(cb.equal(rowRoot.get("dataset").get("id"), query.datasetId()));

        Join<DatasetRow, DatasetCell> metricCell = rowRoot.join("cells", JoinType.INNER);
        predicates.add(cb.equal(metricCell.get("column").get("id"), query.metricColumn().getId()));

        Expression<? extends Number> aggExpression = buildAggregationExpression(
                cb, metricCell, query.aggregationType(), predicates
        );
        appendFilterAndDatePredicates(cb, rowRoot, predicates, query.filters(), query.dateColumn(), query.dateFrom(), query.dateTo());

        cq.multiselect(aggExpression.alias("val")).where(predicates.toArray(Predicate[]::new));
        Tuple single = entityManager.createQuery(cq).getSingleResult();
        return normalizeNumber(single.get("val", Number.class));
    }

    private void appendFilterAndDatePredicates(
            CriteriaBuilder cb,
            Root<DatasetRow> rowRoot,
            List<Predicate> predicates,
            List<ValidatedFilter> filters,
            DatasetColumn dateColumn,
            LocalDate dateFrom,
            LocalDate dateTo) {

        for (ValidatedFilter filter : filters) {
            Join<DatasetRow, DatasetCell> filterCell = rowRoot.join("cells", JoinType.INNER);
            predicates.add(cb.equal(filterCell.get("column").get("id"), filter.column().getId()));
            predicates.add(buildFilterPredicate(cb, filterCell, filter));
        }

        if (dateColumn != null && (dateFrom != null || dateTo != null)) {
            Join<DatasetRow, DatasetCell> dateCell = rowRoot.join("cells", JoinType.INNER);
            predicates.add(cb.equal(dateCell.get("column").get("id"), dateColumn.getId()));
            if (dateFrom != null) {
                predicates.add(cb.greaterThanOrEqualTo(dateCell.get("dateValue"), dateFrom));
            }
            if (dateTo != null) {
                predicates.add(cb.lessThanOrEqualTo(dateCell.get("dateValue"), dateTo));
            }
        }
    }

    private Expression<? extends Number> buildAggregationExpression(
            CriteriaBuilder cb,
            Join<DatasetRow, DatasetCell> metricCell,
            AggregationType aggregationType,
            List<Predicate> predicates) {

        Path<BigDecimal> numericPath = metricCell.get("numericValue");
        return switch (aggregationType) {
            case SUM -> cb.sum(numericPath);
            case AVG -> cb.avg(numericPath);
            case MIN -> cb.min(numericPath);
            case MAX -> cb.max(numericPath);
            case COUNT -> {
                predicates.add(cb.isNotNull(metricCell.get("textValue")));
                yield cb.count(metricCell.get("id"));
            }
            case COUNT_DISTINCT -> {
                predicates.add(cb.isNotNull(metricCell.get("textValue")));
                yield cb.countDistinct(metricCell.get("textValue"));
            }
        };
    }

    private Predicate buildFilterPredicate(
            CriteriaBuilder cb,
            Join<DatasetRow, DatasetCell> filterCell,
            ValidatedFilter filter) {

        ColumnDataType type = filter.column().getDataType();
        FilterOperator op = filter.operator();

        return switch (type) {
            case NUMERIC -> {
                Path<BigDecimal> numPath = filterCell.get("numericValue");
                yield switch (op) {
                    case EQ -> cb.equal(numPath, filter.numericValue());
                    case NEQ -> cb.notEqual(numPath, filter.numericValue());
                    case IN -> numPath.in(filter.numericValues());
                    case GT -> cb.greaterThan(numPath, filter.numericValue());
                    case GTE -> cb.greaterThanOrEqualTo(numPath, filter.numericValue());
                    case LT -> cb.lessThan(numPath, filter.numericValue());
                    case LTE -> cb.lessThanOrEqualTo(numPath, filter.numericValue());
                    default -> throw new IllegalArgumentException("Unsupported numeric filter operator: " + op);
                };
            }
            case DATE -> {
                Path<LocalDate> datePath = filterCell.get("dateValue");
                yield switch (op) {
                    case EQ -> cb.equal(datePath, filter.dateValue());
                    case NEQ -> cb.notEqual(datePath, filter.dateValue());
                    case IN -> datePath.in(filter.dateValues());
                    case GT -> cb.greaterThan(datePath, filter.dateValue());
                    case GTE -> cb.greaterThanOrEqualTo(datePath, filter.dateValue());
                    case LT -> cb.lessThan(datePath, filter.dateValue());
                    case LTE -> cb.lessThanOrEqualTo(datePath, filter.dateValue());
                    default -> throw new IllegalArgumentException("Unsupported date filter operator: " + op);
                };
            }
            case BOOLEAN -> {
                Path<Boolean> boolPath = filterCell.get("booleanValue");
                yield switch (op) {
                    case EQ -> cb.equal(boolPath, filter.booleanValue());
                    case NEQ -> cb.notEqual(boolPath, filter.booleanValue());
                    case IN -> boolPath.in(filter.booleanValues());
                    default -> throw new IllegalArgumentException("Unsupported boolean filter operator: " + op);
                };
            }
            case CATEGORICAL, TEXT -> {
                Expression<String> lowerText = cb.lower(filterCell.get("textValue"));
                yield switch (op) {
                    case EQ -> cb.equal(lowerText, filter.rawValue().trim().toLowerCase(Locale.ROOT));
                    case NEQ -> cb.notEqual(lowerText, filter.rawValue().trim().toLowerCase(Locale.ROOT));
                    case IN -> lowerText.in(
                            filter.rawValues().stream()
                                    .map(v -> v.trim().toLowerCase(Locale.ROOT))
                                    .toList()
                    );
                    case CONTAINS -> cb.like(
                            lowerText,
                            "%" + escapeLikePattern(filter.rawValue().trim().toLowerCase(Locale.ROOT)) + "%",
                            '\\'
                    );
                    default -> throw new IllegalArgumentException("Unsupported text filter operator: " + op);
                };
            }
        };
    }

    private String escapeLikePattern(String input) {
        return input
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    private BigDecimal normalizeNumber(Number number) {
        if (number == null) {
            return BigDecimal.ZERO;
        }
        if (number instanceof BigDecimal bd) {
            return bd.setScale(2, RoundingMode.HALF_UP).stripTrailingZeros().scale() < 0
                    ? bd.setScale(0, RoundingMode.HALF_UP)
                    : bd.setScale(2, RoundingMode.HALF_UP);
        }
        if (number instanceof Long || number instanceof Integer) {
            return BigDecimal.valueOf(number.longValue());
        }
        BigDecimal scaled = BigDecimal.valueOf(number.doubleValue()).setScale(2, RoundingMode.HALF_UP);
        return scaled.stripTrailingZeros().scale() < 0
                ? scaled.setScale(0, RoundingMode.HALF_UP)
                : scaled;
    }

    private BigDecimal computeSeriesSummary(List<MetricDataPointDto> series, AggregationType aggregationType) {
        if (series.isEmpty()) {
            return BigDecimal.ZERO;
        }
        return switch (aggregationType) {
            case SUM, COUNT, COUNT_DISTINCT -> series.stream()
                    .map(MetricDataPointDto::value)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            case MIN -> series.stream()
                    .map(MetricDataPointDto::value)
                    .min(BigDecimal::compareTo)
                    .orElse(BigDecimal.ZERO);
            case MAX -> series.stream()
                    .map(MetricDataPointDto::value)
                    .max(BigDecimal::compareTo)
                    .orElse(BigDecimal.ZERO);
            case AVG -> series.stream()
                    .map(MetricDataPointDto::value)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(series.size()), 2, RoundingMode.HALF_UP);
        };
    }
}
