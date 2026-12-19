package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.config.CacheConfig;
import com.dashboard.dynamicdashboard.dto.GenerateDashboardRequest;
import com.dashboard.dynamicdashboard.dto.MetricDefinitionResponse;
import com.dashboard.dynamicdashboard.dto.MetricExecutionRequest;
import com.dashboard.dynamicdashboard.dto.MetricFilterDto;
import com.dashboard.dynamicdashboard.dto.MetricRequest;
import com.dashboard.dynamicdashboard.dto.MetricResultResponse;
import com.dashboard.dynamicdashboard.dto.SelectedMetricDto;
import com.dashboard.dynamicdashboard.entities.Dataset;
import com.dashboard.dynamicdashboard.entities.DatasetColumn;
import com.dashboard.dynamicdashboard.entities.MetricDefinition;
import com.dashboard.dynamicdashboard.entities.WorkspaceMember;
import com.dashboard.dynamicdashboard.enums.*;
import com.dashboard.dynamicdashboard.exceptions.InvalidMetricConfigException;
import com.dashboard.dynamicdashboard.exceptions.ResourceNotFoundException;
import com.dashboard.dynamicdashboard.mappers.MetricMapper;
import com.dashboard.dynamicdashboard.repositories.MetricDefinitionRepository;
import com.dashboard.dynamicdashboard.repositories.WidgetConfigRepository;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class MetricService {

    private final MetricDefinitionRepository metricRepository;
    private final WidgetConfigRepository widgetRepository;
    private final DatasetService datasetService;
    private final WorkspaceAccessService accessService;
    private final AuditService auditService;
    private final MetricMapper metricMapper;
    private final MetricQueryExecutor queryExecutor;
    private final CacheManager cacheManager;

    public MetricService(
            MetricDefinitionRepository metricRepository,
            WidgetConfigRepository widgetRepository,
            DatasetService datasetService,
            WorkspaceAccessService accessService,
            AuditService auditService,
            MetricMapper metricMapper,
            MetricQueryExecutor queryExecutor,
            CacheManager cacheManager) {
        this.metricRepository = metricRepository;
        this.widgetRepository = widgetRepository;
        this.datasetService = datasetService;
        this.accessService = accessService;
        this.auditService = auditService;
        this.metricMapper = metricMapper;
        this.queryExecutor = queryExecutor;
        this.cacheManager = cacheManager;
    }

    @Transactional
    public List<MetricDefinitionResponse> createMetrics(GenerateDashboardRequest request, Long userId) {
        Dataset dataset = datasetService.loadAuthorizedDataset(request.datasetId(), userId, WorkspaceRole.EDITOR);
        WorkspaceMember member = accessService.requireMembership(
                dataset.getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );

        List<MetricDefinitionResponse> createdMetrics = new ArrayList<>();

        for (SelectedMetricDto selectedMetric : request.selectedMetrics()) {
            MetricRequest metricRequest = new MetricRequest(
                    selectedMetric.name(),
                    selectedMetric.description(),
                    request.datasetId(),
                    selectedMetric.metricField(),
                    selectedMetric.aggregationType(),
                    selectedMetric.groupByField(),
                    List.of(),
                    null,
                    null,
                    null
            );

            validateMetricRequest(dataset, metricRequest);

            MetricDefinition metric = new MetricDefinition();
            applyRequestToEntity(metric, dataset, metricRequest);
            metric.setCreatedBy(member.getUser());
            MetricDefinition saved = metricRepository.save(metric);
            createdMetrics.add(metricMapper.toResponse(saved));

            auditService.record(
                    dataset.getWorkspace(),
                    member.getUser(),
                    AuditAction.METRIC_CREATED,
                    "METRIC",
                    saved.getId(),
                    "Created metric '" + saved.getName() + "' (" + saved.getAggregationType() + " on " + saved.getMetricField() + ")"
            );
        }

        return createdMetrics;
    }

    @Transactional
    public MetricDefinitionResponse createMetric(MetricRequest request, Long userId) {
        Dataset dataset = datasetService.loadAuthorizedDataset(request.datasetId(), userId, WorkspaceRole.EDITOR);
        WorkspaceMember member = accessService.requireMembership(
                dataset.getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );

        validateMetricRequest(dataset, request);

        MetricDefinition metric = new MetricDefinition();
        applyRequestToEntity(metric, dataset, request);
        metric.setCreatedBy(member.getUser());
        MetricDefinition saved = metricRepository.save(metric);

        auditService.record(
                dataset.getWorkspace(),
                member.getUser(),
                AuditAction.METRIC_CREATED,
                "METRIC",
                saved.getId(),
                "Created metric '" + saved.getName() + "' (" + saved.getAggregationType() + " on " + saved.getMetricField() + ")"
        );

        return metricMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<MetricDefinitionResponse> getDatasetMetrics(Long datasetId, Long userId) {
        datasetService.loadAuthorizedDataset(datasetId, userId, WorkspaceRole.VIEWER);
        return metricRepository.findByDatasetIdOrderByUpdatedAtDesc(datasetId).stream()
                .map(metricMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MetricDefinitionResponse> getWorkspaceMetrics(Long workspaceId, Long userId) {
        accessService.requireMembership(workspaceId, userId, WorkspaceRole.VIEWER);
        return metricRepository.findByWorkspaceIdOrderByUpdatedAtDesc(workspaceId).stream()
                .map(metricMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public MetricDefinitionResponse getMetric(Long metricId, Long userId) {
        MetricDefinition metric = loadAuthorizedMetric(metricId, userId, WorkspaceRole.VIEWER);
        return metricMapper.toResponse(metric);
    }

    @Transactional
    public MetricDefinitionResponse updateMetric(Long metricId, MetricRequest request, Long userId) {
        MetricDefinition metric = loadAuthorizedMetric(metricId, userId, WorkspaceRole.EDITOR);
        Dataset dataset = datasetService.loadAuthorizedDataset(request.datasetId(), userId, WorkspaceRole.EDITOR);
        if (!dataset.getWorkspace().getId().equals(metric.getDataset().getWorkspace().getId())) {
            throw new InvalidMetricConfigException("Cannot move a metric to a dataset in another workspace");
        }

        validateMetricRequest(dataset, request);
        applyRequestToEntity(metric, dataset, request);
        MetricDefinition saved = metricRepository.save(metric);

        evictMetricResultsCache();

        WorkspaceMember member = accessService.requireMembership(
                dataset.getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );
        auditService.record(
                dataset.getWorkspace(),
                member.getUser(),
                AuditAction.METRIC_UPDATED,
                "METRIC",
                saved.getId(),
                "Updated metric '" + saved.getName() + "'"
        );

        return metricMapper.toResponse(saved);
    }

    @Transactional
    public void deleteMetric(Long metricId, Long userId) {
        MetricDefinition metric = loadAuthorizedMetric(metricId, userId, WorkspaceRole.EDITOR);
        WorkspaceMember member = accessService.requireMembership(
                metric.getDataset().getWorkspace().getId(),
                userId,
                WorkspaceRole.EDITOR
        );

        String name = metric.getName();
        widgetRepository.deleteByMetricDefinitionId(metricId);
        metricRepository.delete(metric);
        evictMetricResultsCache();

        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.METRIC_DELETED,
                "METRIC",
                metricId,
                "Deleted metric '" + name + "'"
        );
    }

    @Transactional(readOnly = true)
    public MetricResultResponse previewMetric(MetricRequest request, Long userId) {
        Dataset dataset = datasetService.loadAuthorizedDataset(request.datasetId(), userId, WorkspaceRole.VIEWER);
        MetricQueryExecutor.ValidatedMetricQuery validated = validateAndBuildQuery(null, dataset, request);

        String cacheKey = buildCacheKey(dataset, null, request);
        return executeWithCacheTracking(cacheKey, validated, false);
    }

    @Transactional
    public MetricResultResponse executeSavedMetric(Long metricId, Long userId, boolean forceRefresh) {
        return executeSavedMetric(metricId, userId, MetricExecutionRequest.empty(forceRefresh));
    }

    @Transactional
    public MetricResultResponse executeSavedMetric(
            Long metricId,
            Long userId,
            MetricExecutionRequest executionRequest) {

        MetricDefinition metric = loadAuthorizedMetric(metricId, userId, WorkspaceRole.VIEWER);
        Dataset dataset = metric.getDataset();
        MetricExecutionRequest safeExec = executionRequest == null
                ? MetricExecutionRequest.empty(false)
                : executionRequest;

        List<MetricFilterDto> combinedFilters = new ArrayList<>(metricMapper.deserializeFilters(metric.getFiltersJson()));
        if (!safeExec.runtimeFilters().isEmpty()) {
            combinedFilters.addAll(safeExec.runtimeFilters());
        }

        String effectiveDateField = safeExec.dateField() != null ? safeExec.dateField() : metric.getDateField();
        LocalDate effectiveDateFrom = safeExec.dateFrom() != null ? safeExec.dateFrom() : metric.getDateFrom();
        LocalDate effectiveDateTo = safeExec.dateTo() != null ? safeExec.dateTo() : metric.getDateTo();

        MetricRequest request = new MetricRequest(
                metric.getName(),
                metric.getDescription(),
                dataset.getId(),
                metric.getMetricField(),
                metric.getAggregationType(),
                metric.getGroupByField(),
                combinedFilters,
                effectiveDateField,
                effectiveDateFrom,
                effectiveDateTo
        );

        MetricQueryExecutor.ValidatedMetricQuery validated = validateAndBuildQuery(metric.getId(), dataset, request);
        String cacheKey = buildCacheKey(dataset, metric.getId(), request);
        boolean forceRefresh = Boolean.TRUE.equals(safeExec.forceRefresh());
        MetricResultResponse result = executeWithCacheTracking(cacheKey, validated, forceRefresh);

        if (!result.fromCache() && safeExec.runtimeFilters().isEmpty()
                && safeExec.dateFrom() == null && safeExec.dateTo() == null) {
            metric.setLastCalculatedAt(result.calculatedAt());
            metricRepository.save(metric);
        }
        return result;
    }

    @Transactional(readOnly = true)
    public MetricDefinition loadAuthorizedMetric(Long metricId, Long userId, WorkspaceRole requiredRole) {
        MetricDefinition metric = metricRepository.findByIdWithDetails(metricId)
                .orElseThrow(() -> new ResourceNotFoundException("Metric not found"));
        accessService.requireMembership(metric.getDataset().getWorkspace().getId(), userId, requiredRole);
        return metric;
    }

    public void evictMetricResultsCache() {
        Cache cache = cacheManager.getCache(CacheConfig.METRIC_RESULTS_CACHE);
        if (cache != null) {
            cache.clear();
        }
    }

    private MetricResultResponse executeWithCacheTracking(
            String cacheKey,
            MetricQueryExecutor.ValidatedMetricQuery validated,
            boolean forceRefresh) {

        Cache cache = cacheManager.getCache(CacheConfig.METRIC_RESULTS_CACHE);
        if (forceRefresh && cache != null) {
            cache.evict(cacheKey);
        }

        boolean wasCached = cache != null && cache.get(cacheKey) != null;
        long startNanos = System.nanoTime();
        MetricResultResponse result = queryExecutor.executeCriteriaQuery(cacheKey, validated);
        long elapsedMs = Math.max(1L, (System.nanoTime() - startNanos) / 1_000_000L);

        return wasCached ? result.withCacheStatus(true, elapsedMs) : result;
    }

    private void validateMetricRequest(Dataset dataset, MetricRequest request) {
        validateAndBuildQuery(null, dataset, request);
    }

    private Map<String, DatasetColumn> buildColumnLookup(Dataset dataset) {
        Map<String, DatasetColumn> map = new HashMap<>();
        for (DatasetColumn col : dataset.getColumns()) {
            if (col.getNormalizedName() != null) {
                map.putIfAbsent(col.getNormalizedName().toLowerCase(Locale.ROOT), col);
            }
            if (col.getColumnName() != null) {
                map.putIfAbsent(col.getColumnName().trim().toLowerCase(Locale.ROOT), col);
            }
        }
        return map;
    }

    private MetricQueryExecutor.ValidatedMetricQuery validateAndBuildQuery(
            Long metricId,
            Dataset dataset,
            MetricRequest request) {

        Map<String, DatasetColumn> columnMap = buildColumnLookup(dataset);

        DatasetColumn metricCol = resolveColumn(columnMap, request.metricField(), "metricField");
        if (request.aggregationType() != AggregationType.COUNT
                && request.aggregationType() != AggregationType.COUNT_DISTINCT
                && !metricCol.isNumeric()) {
            throw new InvalidMetricConfigException(
                    request.aggregationType() + " aggregation requires a NUMERIC column, but '"
                            + metricCol.getNormalizedName() + "' has type " + metricCol.getDataType()
            );
        }

        DatasetColumn groupByCol = null;
        if (request.groupByField() != null) {
            groupByCol = resolveColumn(columnMap, request.groupByField(), "groupByField");
            if (!groupByCol.isCategorical() && !groupByCol.isDateCompatible()) {
                throw new InvalidMetricConfigException(
                        "Cannot group by '" + groupByCol.getNormalizedName()
                                + "' of type " + groupByCol.getDataType()
                                + ". Choose a CATEGORICAL, DATE, or BOOLEAN column."
                );
            }
        }

        List<MetricQueryExecutor.ValidatedFilter> validatedFilters = new ArrayList<>();
        List<String> filterDescriptions = new ArrayList<>();

        for (MetricFilterDto filterDto : request.filters()) {
            DatasetColumn filterCol = resolveColumn(columnMap, filterDto.field(), "filter field");
            MetricQueryExecutor.ValidatedFilter validatedFilter = validateFilter(filterCol, filterDto);
            validatedFilters.add(validatedFilter);
            if (filterDto.operator() == FilterOperator.IN) {
                filterDescriptions.add(
                        filterCol.getNormalizedName() + " IN [" + String.join(", ", validatedFilter.rawValues()) + "]"
                );
            } else {
                filterDescriptions.add(
                        filterCol.getNormalizedName() + " " + filterDto.operator().name() + " '" + validatedFilter.rawValue() + "'"
                );
            }
        }

        DatasetColumn dateCol = null;
        String dateRangeSummary = "All dates";
        if (request.dateField() != null) {
            dateCol = resolveColumn(columnMap, request.dateField(), "dateField");
            if (!dateCol.isDateCompatible()) {
                throw new InvalidMetricConfigException(
                        "Date range filter requires a DATE column, but '" + dateCol.getNormalizedName()
                                + "' has type " + dateCol.getDataType()
                );
            }
            if (request.dateFrom() != null && request.dateTo() != null
                    && request.dateFrom().isAfter(request.dateTo())) {
                throw new InvalidMetricConfigException("dateFrom cannot be after dateTo");
            }
            if (request.dateFrom() != null || request.dateTo() != null) {
                dateRangeSummary = dateCol.getNormalizedName()
                        + (request.dateFrom() != null ? " from " + request.dateFrom() : "")
                        + (request.dateTo() != null ? " to " + request.dateTo() : "");
            }
        } else if (request.dateFrom() != null || request.dateTo() != null) {
            throw new InvalidMetricConfigException("dateField must be specified when providing dateFrom or dateTo");
        }

        String safeSummary = buildSafeQuerySummary(
                dataset.getName(),
                metricCol.getNormalizedName(),
                request.aggregationType(),
                groupByCol == null ? null : groupByCol.getNormalizedName(),
                filterDescriptions,
                dateRangeSummary
        );

        return new MetricQueryExecutor.ValidatedMetricQuery(
                metricId,
                request.name(),
                dataset.getId(),
                dataset.getName(),
                metricCol,
                request.aggregationType(),
                groupByCol,
                validatedFilters,
                dateCol,
                request.dateFrom(),
                request.dateTo(),
                filterDescriptions,
                dateRangeSummary,
                safeSummary
        );
    }

    private DatasetColumn resolveColumn(
            Map<String, DatasetColumn> columnMap,
            String fieldName,
            String paramName) {

        if (fieldName == null || fieldName.isBlank()) {
            throw new InvalidMetricConfigException(paramName + " cannot be blank");
        }
        DatasetColumn col = columnMap.get(fieldName.trim().toLowerCase(Locale.ROOT));
        if (col == null) {
            throw new InvalidMetricConfigException(
                    "Unknown column '" + fieldName + "' for " + paramName
                            + ". Only detected dataset columns are allowed."
            );
        }
        return col;
    }

    public List<MetricQueryExecutor.ValidatedFilter> validateFilterList(
            Dataset dataset,
            List<MetricFilterDto> filters) {
        if (filters == null || filters.isEmpty()) {
            return List.of();
        }
        Map<String, DatasetColumn> columnMap = buildColumnLookup(dataset);
        List<MetricQueryExecutor.ValidatedFilter> validated = new ArrayList<>(filters.size());
        for (MetricFilterDto dto : filters) {
            DatasetColumn col = resolveColumn(columnMap, dto.field(), "filter field");
            validated.add(validateFilter(col, dto));
        }
        return validated;
    }

    public DatasetColumn resolveDateColumn(Dataset dataset, String dateField) {
        if (dateField == null || dateField.isBlank()) {
            return null;
        }
        Map<String, DatasetColumn> columnMap = buildColumnLookup(dataset);
        DatasetColumn dateCol = resolveColumn(columnMap, dateField, "dateField");
        if (!dateCol.isDateCompatible()) {
            throw new InvalidMetricConfigException(
                    "Date range filter requires a DATE column, but '" + dateCol.getNormalizedName()
                            + "' has type " + dateCol.getDataType()
            );
        }
        return dateCol;
    }

    private MetricQueryExecutor.ValidatedFilter validateFilter(DatasetColumn col, MetricFilterDto dto) {
        FilterOperator op = dto.operator();
        List<String> multi = dto.resolvedValues();
        if (multi.isEmpty()) {
            throw new InvalidMetricConfigException("Filter value is required for column '" + col.getNormalizedName() + "'");
        }
        String raw = multi.get(0);

        return switch (col.getDataType()) {
            case NUMERIC -> {
                if (op == FilterOperator.CONTAINS) {
                    throw new InvalidMetricConfigException("CONTAINS operator is not valid for NUMERIC column '" + col.getNormalizedName() + "'");
                }
                List<BigDecimal> nums = new ArrayList<>(multi.size());
                for (String item : multi) {
                    BigDecimal num = CsvParserService.tryParseBigDecimal(item);
                    if (num == null) {
                        throw new InvalidMetricConfigException("Filter value '" + item + "' is not a valid number for column '" + col.getNormalizedName() + "'");
                    }
                    nums.add(num);
                }
                yield new MetricQueryExecutor.ValidatedFilter(col, op, raw, multi, nums.get(0), nums, null, List.of(), null, List.of());
            }
            case DATE -> {
                if (op == FilterOperator.CONTAINS) {
                    throw new InvalidMetricConfigException("CONTAINS operator is not valid for DATE column '" + col.getNormalizedName() + "'");
                }
                List<LocalDate> dates = new ArrayList<>(multi.size());
                for (String item : multi) {
                    LocalDate date = CsvParserService.tryParseDate(item);
                    if (date == null) {
                        throw new InvalidMetricConfigException("Filter value '" + item + "' is not a valid date (use YYYY-MM-DD) for column '" + col.getNormalizedName() + "'");
                    }
                    dates.add(date);
                }
                yield new MetricQueryExecutor.ValidatedFilter(col, op, raw, multi, null, List.of(), dates.get(0), dates, null, List.of());
            }
            case BOOLEAN -> {
                if (op != FilterOperator.EQ && op != FilterOperator.NEQ && op != FilterOperator.IN) {
                    throw new InvalidMetricConfigException("Only EQ, NEQ, and IN operators are valid for BOOLEAN column '" + col.getNormalizedName() + "'");
                }
                List<Boolean> bools = new ArrayList<>(multi.size());
                for (String item : multi) {
                    if (!"true".equalsIgnoreCase(item) && !"false".equalsIgnoreCase(item)) {
                        throw new InvalidMetricConfigException("Filter value '" + item + "' must be true or false for BOOLEAN column '" + col.getNormalizedName() + "'");
                    }
                    bools.add(Boolean.parseBoolean(item));
                }
                yield new MetricQueryExecutor.ValidatedFilter(col, op, raw, multi, null, List.of(), null, List.of(), bools.get(0), bools);
            }
            case CATEGORICAL, TEXT -> {
                if (op != FilterOperator.EQ && op != FilterOperator.NEQ && op != FilterOperator.IN && op != FilterOperator.CONTAINS) {
                    throw new InvalidMetricConfigException("Only EQ, NEQ, IN, and CONTAINS operators are valid for text column '" + col.getNormalizedName() + "'");
                }
                yield new MetricQueryExecutor.ValidatedFilter(col, op, raw, multi, null, List.of(), null, List.of(), null, List.of());
            }
        };
    }

    private String buildSafeQuerySummary(
            String datasetName,
            String metricField,
            AggregationType aggregationType,
            String groupByField,
            List<String> filters,
            String dateRangeSummary) {

        StringBuilder sb = new StringBuilder();
        sb.append("Calculate ")
                .append(aggregationType.name())
                .append("(")
                .append(metricField)
                .append(") across dataset '")
                .append(datasetName)
                .append("'");

        if (groupByField != null) {
            sb.append(" grouped by ").append(groupByField);
        }
        if (!filters.isEmpty()) {
            sb.append(" where ").append(String.join(" AND ", filters));
        }
        if (!"All dates".equals(dateRangeSummary)) {
            sb.append(" within ").append(dateRangeSummary);
        }
        return sb.toString();
    }

    private void applyRequestToEntity(MetricDefinition entity, Dataset dataset, MetricRequest request) {
        entity.setName(request.name());
        entity.setDescription(request.description());
        entity.setDataset(dataset);
        entity.setMetricField(request.metricField().toLowerCase(Locale.ROOT));
        entity.setAggregationType(request.aggregationType());
        entity.setGroupByField(request.groupByField() == null ? null : request.groupByField().toLowerCase(Locale.ROOT));
        entity.setFiltersJson(metricMapper.serializeFilters(request.filters()));
        entity.setDateField(request.dateField() == null ? null : request.dateField().toLowerCase(Locale.ROOT));
        entity.setDateFrom(request.dateFrom());
        entity.setDateTo(request.dateTo());
    }

    private String buildCacheKey(Dataset dataset, Long metricId, MetricRequest request) {
        String filtersKey = request.filters().stream()
                .map(f -> {
                    String vals = f.resolvedValues().stream()
                            .map(v -> v.toLowerCase(Locale.ROOT))
                            .sorted()
                            .collect(Collectors.joining(","));
                    return f.field().toLowerCase(Locale.ROOT) + ":" + f.operator().name() + ":" + vals;
                })
                .sorted()
                .collect(Collectors.joining("|"));

        return String.join("::",
                "ws=" + dataset.getWorkspace().getId(),
                "ds=" + dataset.getId(),
                "ref=" + dataset.getLastRefreshedAt(),
                "mid=" + (metricId == null ? "preview" : metricId),
                "name=" + request.name(),
                "agg=" + request.aggregationType().name(),
                "mf=" + request.metricField().toLowerCase(Locale.ROOT),
                "gb=" + (request.groupByField() == null ? "-" : request.groupByField().toLowerCase(Locale.ROOT)),
                "flt=" + filtersKey,
                "df=" + (request.dateField() == null ? "-" : request.dateField().toLowerCase(Locale.ROOT)),
                "from=" + (request.dateFrom() == null ? "-" : request.dateFrom()),
                "to=" + (request.dateTo() == null ? "-" : request.dateTo())
        );
    }
}
