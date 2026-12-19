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
            BigDecimal numericValue,
            LocalDate dateValue,
            Boolean booleanValue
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

        for (ValidatedFilter filter : query.filters()) {
            Join<DatasetRow, DatasetCell> filterCell = rowRoot.join("cells", JoinType.INNER);
            predicates.add(cb.equal(filterCell.get("column").get("id"), filter.column().getId()));
            predicates.add(buildFilterPredicate(cb, filterCell, filter));
        }

        if (query.dateColumn() != null && (query.dateFrom() != null || query.dateTo() != null)) {
            Join<DatasetRow, DatasetCell> dateCell = rowRoot.join("cells", JoinType.INNER);
            predicates.add(cb.equal(dateCell.get("column").get("id"), query.dateColumn().getId()));
            if (query.dateFrom() != null) {
                predicates.add(cb.greaterThanOrEqualTo(dateCell.get("dateValue"), query.dateFrom()));
            }
            if (query.dateTo() != null) {
                predicates.add(cb.lessThanOrEqualTo(dateCell.get("dateValue"), query.dateTo()));
            }
        }

        List<MetricDataPointDto> series = new ArrayList<>();
        BigDecimal summaryValue;

        if (query.groupByColumn() != null) {
            Join<DatasetRow, DatasetCell> groupCell = rowRoot.join("cells", JoinType.INNER);
            predicates.add(cb.equal(groupCell.get("column").get("id"), query.groupByColumn().getId()));

            Path<String> groupLabelPath = groupCell.get("textValue");
            cq.multiselect(groupLabelPath.alias("label"), aggExpression.alias("val"));
            cq.where(predicates.toArray(Predicate[]::new));
            cq.groupBy(groupLabelPath);

            if (query.groupByColumn().isDateCompatible()) {
                cq.orderBy(cb.asc(groupLabelPath));
            } else {
                cq.orderBy(cb.desc(aggExpression));
            }

            List<Tuple> tuples = entityManager.createQuery(cq).getResultList();
            for (Tuple tuple : tuples) {
                String rawLabel = tuple.get("label", String.class);
                String label = (rawLabel == null || rawLabel.isBlank()) ? "(Blank)" : rawLabel;
                Number rawNumber = tuple.get("val", Number.class);
                series.add(new MetricDataPointDto(label, normalizeNumber(rawNumber)));
            }
            summaryValue = computeSeriesSummary(series, query.aggregationType());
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
                    default -> throw new IllegalArgumentException("Unsupported boolean filter operator: " + op);
                };
            }
            case CATEGORICAL, TEXT -> {
                Expression<String> lowerText = cb.lower(filterCell.get("textValue"));
                String target = filter.rawValue().trim().toLowerCase(Locale.ROOT);
                yield switch (op) {
                    case EQ -> cb.equal(lowerText, target);
                    case NEQ -> cb.notEqual(lowerText, target);
                    case CONTAINS -> cb.like(lowerText, "%" + escapeLikePattern(target) + "%", '\\');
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
        return BigDecimal.valueOf(number.doubleValue()).setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal computeSeriesSummary(List<MetricDataPointDto> series, AggregationType aggregationType) {
        if (series.isEmpty()) {
            return BigDecimal.ZERO;
        }
        return switch (aggregationType) {
            case SUM, COUNT -> series.stream()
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
