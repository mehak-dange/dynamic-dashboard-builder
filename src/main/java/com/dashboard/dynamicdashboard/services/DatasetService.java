package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.config.CacheConfig;
import com.dashboard.dynamicdashboard.dto.DatasetAnalysisResponse;
import com.dashboard.dynamicdashboard.dto.DatasetColumnResponse;
import com.dashboard.dynamicdashboard.dto.DatasetPreviewResponse;
import com.dashboard.dynamicdashboard.dto.DatasetResponse;
import com.dashboard.dynamicdashboard.dto.FilterOptionDto;
import com.dashboard.dynamicdashboard.entities.*;
import com.dashboard.dynamicdashboard.enums.AuditAction;
import com.dashboard.dynamicdashboard.enums.ColumnDataType;
import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import com.dashboard.dynamicdashboard.exceptions.BadRequestException;
import com.dashboard.dynamicdashboard.exceptions.ResourceNotFoundException;
import com.dashboard.dynamicdashboard.mappers.DatasetMapper;
import com.dashboard.dynamicdashboard.repositories.DatasetCellRepository;
import com.dashboard.dynamicdashboard.repositories.DatasetColumnRepository;
import com.dashboard.dynamicdashboard.repositories.DatasetRepository;
import com.dashboard.dynamicdashboard.repositories.DatasetRowRepository;
import com.dashboard.dynamicdashboard.repositories.MetricDefinitionRepository;
import com.dashboard.dynamicdashboard.repositories.WidgetConfigRepository;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.*;

@Service
public class DatasetService {

    private static final int BATCH_SIZE = 250;

    private final DatasetRepository datasetRepository;
    private final DatasetColumnRepository columnRepository;
    private final DatasetRowRepository rowRepository;
    private final DatasetCellRepository cellRepository;
    private final MetricDefinitionRepository metricRepository;
    private final WidgetConfigRepository widgetRepository;
    private final CsvParserService csvParserService;
    private final DatasetAnalysisService datasetAnalysisService;
    private final MetricQueryExecutor metricQueryExecutor;
    private final WorkspaceAccessService accessService;
    private final AuditService auditService;
    private final DatasetMapper datasetMapper;

    public DatasetService(
            DatasetRepository datasetRepository,
            DatasetColumnRepository columnRepository,
            DatasetRowRepository rowRepository,
            DatasetCellRepository cellRepository,
            MetricDefinitionRepository metricRepository,
            WidgetConfigRepository widgetRepository,
            CsvParserService csvParserService,
            DatasetAnalysisService datasetAnalysisService,
            MetricQueryExecutor metricQueryExecutor,
            WorkspaceAccessService accessService,
            AuditService auditService,
            DatasetMapper datasetMapper) {
        this.datasetRepository = datasetRepository;
        this.columnRepository = columnRepository;
        this.rowRepository = rowRepository;
        this.cellRepository = cellRepository;
        this.metricRepository = metricRepository;
        this.widgetRepository = widgetRepository;
        this.csvParserService = csvParserService;
        this.datasetAnalysisService = datasetAnalysisService;
        this.metricQueryExecutor = metricQueryExecutor;
        this.accessService = accessService;
        this.auditService = auditService;
        this.datasetMapper = datasetMapper;
    }

    @Transactional
    @CacheEvict(value = CacheConfig.METRIC_RESULTS_CACHE, allEntries = true)
    public DatasetResponse uploadCsv(
            Long workspaceId,
            String name,
            String description,
            MultipartFile file,
            Long userId) {

        WorkspaceMember member = accessService.requireMembership(workspaceId, userId, WorkspaceRole.EDITOR);
        if (name == null || name.isBlank()) {
            throw new BadRequestException("Dataset name is required");
        }

        CsvParserService.ParsedCsvResult parsed = csvParserService.parse(file);

        Dataset dataset = new Dataset();
        dataset.setName(name.trim());
        dataset.setDescription(description == null ? null : description.trim());
        dataset.setOriginalFileName(parsed.safeFileName());
        dataset.setFileSizeBytes(file.getSize());
        dataset.setWorkspace(member.getWorkspace());
        dataset.setUploadedBy(member.getUser());
        dataset.setRowCount(parsed.rows().size());
        dataset.setColumnCount(parsed.columns().size());

        for (CsvParserService.ParsedColumn colMeta : parsed.columns()) {
            DatasetColumn col = new DatasetColumn();
            col.setDataset(dataset);
            col.setColumnName(colMeta.originalName());
            col.setNormalizedName(colMeta.normalizedName());
            col.setColumnIndex(colMeta.index());
            col.setDataType(colMeta.dataType());
            col.setNullable(colMeta.nullable());
            col.setNumeric(colMeta.numeric());
            col.setCategorical(colMeta.categorical());
            col.setDateCompatible(colMeta.dateCompatible());
            dataset.getColumns().add(col);
        }

        Dataset savedDataset = datasetRepository.save(dataset);
        List<DatasetColumn> savedColumns = savedDataset.getColumns();

        List<DatasetRow> rowBatch = new ArrayList<>(BATCH_SIZE);
        List<List<CsvParserService.ParsedCell>> cellMetaBatch = new ArrayList<>(BATCH_SIZE);

        for (int rowIdx = 0; rowIdx < parsed.rows().size(); rowIdx++) {
            DatasetRow rowEntity = new DatasetRow();
            rowEntity.setDataset(savedDataset);
            rowEntity.setRowIndex(rowIdx);
            rowBatch.add(rowEntity);
            cellMetaBatch.add(parsed.rows().get(rowIdx));

            if (rowBatch.size() == BATCH_SIZE || rowIdx == parsed.rows().size() - 1) {
                persistRowAndCellBatch(savedDataset, savedColumns, rowBatch, cellMetaBatch);
                rowBatch.clear();
                cellMetaBatch.clear();
            }
        }

        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.DATASET_UPLOADED,
                "DATASET",
                savedDataset.getId(),
                "Uploaded CSV dataset '" + savedDataset.getName() + "' (" + savedDataset.getRowCount() + " rows)"
        );

        return datasetMapper.toResponse(savedDataset);
    }

    private void persistRowAndCellBatch(
            Dataset dataset,
            List<DatasetColumn> columns,
            List<DatasetRow> rowBatch,
            List<List<CsvParserService.ParsedCell>> cellMetaBatch) {

        List<DatasetRow> savedRows = rowRepository.saveAll(rowBatch);
        List<DatasetCell> cellsToSave = new ArrayList<>(savedRows.size() * columns.size());

        for (int i = 0; i < savedRows.size(); i++) {
            DatasetRow savedRow = savedRows.get(i);
            List<CsvParserService.ParsedCell> rowValues = cellMetaBatch.get(i);
            for (int colIdx = 0; colIdx < columns.size(); colIdx++) {
                CsvParserService.ParsedCell val = rowValues.get(colIdx);
                DatasetCell cell = new DatasetCell();
                cell.setRow(savedRow);
                cell.setDataset(dataset);
                cell.setColumn(columns.get(colIdx));
                cell.setTextValue(val.textValue());
                cell.setNumericValue(val.numericValue());
                cell.setDateValue(val.dateValue());
                cell.setBooleanValue(val.booleanValue());
                cellsToSave.add(cell);
            }
        }
        cellRepository.saveAll(cellsToSave);
    }

    @Transactional(readOnly = true)
    public List<DatasetResponse> getWorkspaceDatasets(Long workspaceId, Long userId) {
        accessService.requireMembership(workspaceId, userId, WorkspaceRole.VIEWER);
        return datasetRepository.findByWorkspaceIdOrderByCreatedAtDesc(workspaceId).stream()
                .map(datasetMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public DatasetResponse getDataset(Long datasetId, Long userId) {
        Dataset dataset = loadAuthorizedDataset(datasetId, userId, WorkspaceRole.VIEWER);
        return datasetMapper.toResponse(dataset);
    }

    @Transactional(readOnly = true)
    public DatasetAnalysisResponse analyzeDataset(Long datasetId, Long userId) {
        Dataset dataset = loadAuthorizedDataset(datasetId, userId, WorkspaceRole.VIEWER);
        return datasetAnalysisService.analyzeDataset(dataset);
    }

    @Transactional(readOnly = true)
    public List<FilterOptionDto> getFilterOptions(Long datasetId, Long userId) {
        Dataset dataset = loadAuthorizedDataset(datasetId, userId, WorkspaceRole.VIEWER);
        return buildFilterOptionsForDataset(dataset);
    }

    public List<FilterOptionDto> buildCascadingFilterOptionsForDataset(
            Dataset dataset,
            com.dashboard.dynamicdashboard.dto.MetricExecutionRequest activeFilters,
            MetricService metricService) {

        // Find matching row IDs for each column excluding filters on that column itself
        Set<String> datasetColNames = dataset.getColumns().stream()
                .map(c -> c.getNormalizedName().toLowerCase(Locale.ROOT))
                .collect(java.util.stream.Collectors.toSet());

        List<com.dashboard.dynamicdashboard.dto.MetricFilterDto> applicableFilters = activeFilters.runtimeFilters()
                .stream()
                .filter(f -> datasetColNames.contains(f.field().trim().toLowerCase(Locale.ROOT)))
                .toList();

        DatasetColumn dateCol = null;
        if (activeFilters.dateField() != null
                && datasetColNames.contains(activeFilters.dateField().trim().toLowerCase(Locale.ROOT))
                && (activeFilters.dateFrom() != null || activeFilters.dateTo() != null)) {
            dateCol = metricService.resolveDateColumn(dataset, activeFilters.dateField());
        }

        List<FilterOptionDto> options = new ArrayList<>();
        for (DatasetColumn col : dataset.getColumns()) {
            String colNorm = col.getNormalizedName().toLowerCase(Locale.ROOT);
            List<com.dashboard.dynamicdashboard.dto.MetricFilterDto> otherFilters = applicableFilters.stream()
                    .filter(f -> !f.field().trim().toLowerCase(Locale.ROOT).equals(colNorm))
                    .toList();

            boolean applyDateHere = dateCol != null && !dateCol.getNormalizedName().equalsIgnoreCase(colNorm);
            List<Long> matchingRowIds = null;
            if (!otherFilters.isEmpty() || applyDateHere) {
                List<MetricQueryExecutor.ValidatedFilter> validated = metricService.validateFilterList(dataset, otherFilters);
                matchingRowIds = metricQueryExecutor.findMatchingRowIds(
                        dataset.getId(),
                        validated,
                        applyDateHere ? dateCol : null,
                        applyDateHere ? activeFilters.dateFrom() : null,
                        applyDateHere ? activeFilters.dateTo() : null
                );
            }

            options.add(buildSingleColumnOption(dataset, col, matchingRowIds));
        }
        return options;
    }

    public List<FilterOptionDto> buildFilterOptionsForDataset(Dataset dataset) {
        List<FilterOptionDto> options = new ArrayList<>();
        for (DatasetColumn col : dataset.getColumns()) {
            options.add(buildSingleColumnOption(dataset, col, null));
        }
        return options;
    }

    private FilterOptionDto buildSingleColumnOption(Dataset dataset, DatasetColumn col, List<Long> matchingRowIds) {
        List<String> distinctValues = List.of();
        java.math.BigDecimal minNum = null;
        java.math.BigDecimal maxNum = null;
        java.time.LocalDate minDate = null;
        java.time.LocalDate maxDate = null;

        if (matchingRowIds != null && matchingRowIds.isEmpty()) {
            return new FilterOptionDto(
                    dataset.getId(), dataset.getName(), col.getColumnName(), col.getNormalizedName(),
                    col.getDataType(), col.isNumeric(), col.isCategorical(), col.isDateCompatible(),
                    distinctValues, null, null, null, null
            );
        }

        if (col.getDataType() == ColumnDataType.CATEGORICAL || col.getDataType() == ColumnDataType.BOOLEAN) {
            List<String> rawDistinct = matchingRowIds == null
                    ? cellRepository.findDistinctTextValuesByColumnId(col.getId())
                    : cellRepository.findDistinctTextValuesByColumnIdAndRowIds(col.getId(), matchingRowIds);
            if (rawDistinct.size() <= 100) {
                distinctValues = rawDistinct;
            }
        } else if (col.isNumeric()) {
            List<Object[]> bounds = matchingRowIds == null
                    ? cellRepository.findNumericBoundsByColumnId(col.getId())
                    : cellRepository.findNumericBoundsByColumnIdAndRowIds(col.getId(), matchingRowIds);
            if (!bounds.isEmpty() && bounds.get(0)[0] != null) {
                minNum = (java.math.BigDecimal) bounds.get(0)[0];
                maxNum = (java.math.BigDecimal) bounds.get(0)[1];
            }
        } else if (col.isDateCompatible()) {
            List<Object[]> bounds = matchingRowIds == null
                    ? cellRepository.findDateBoundsByColumnId(col.getId())
                    : cellRepository.findDateBoundsByColumnIdAndRowIds(col.getId(), matchingRowIds);
            if (!bounds.isEmpty() && bounds.get(0)[0] != null) {
                minDate = (java.time.LocalDate) bounds.get(0)[0];
                maxDate = (java.time.LocalDate) bounds.get(0)[1];
            }
        }

        return new FilterOptionDto(
                dataset.getId(),
                dataset.getName(),
                col.getColumnName(),
                col.getNormalizedName(),
                col.getDataType(),
                col.isNumeric(),
                col.isCategorical(),
                col.isDateCompatible(),
                distinctValues,
                minNum,
                maxNum,
                minDate,
                maxDate
        );
    }

    @Transactional(readOnly = true)
    public DatasetPreviewResponse previewDataset(Long datasetId, int page, int size, Long userId) {
        Dataset dataset = loadAuthorizedDataset(datasetId, userId, WorkspaceRole.VIEWER);
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);

        Page<DatasetRow> rowPage = rowRepository.findByDatasetIdOrderByRowIndexAsc(
                datasetId,
                PageRequest.of(safePage, safeSize)
        );

        List<Long> rowIds = rowPage.getContent().stream().map(DatasetRow::getId).toList();
        Map<Long, Map<String, Object>> rowCellMap = new HashMap<>();

        if (!rowIds.isEmpty()) {
            List<DatasetCell> cells = cellRepository.findAllByRowIdInWithColumn(rowIds);
            for (DatasetCell cell : cells) {
                Map<String, Object> rowMap = rowCellMap.computeIfAbsent(
                        cell.getRow().getId(),
                        ignored -> new LinkedHashMap<>()
                );
                Object displayVal = resolveCellDisplayValue(cell);
                rowMap.put(cell.getColumn().getNormalizedName(), displayVal);
            }
        }

        List<DatasetColumnResponse> colResponses = dataset.getColumns().stream()
                .map(datasetMapper::toColumnResponse)
                .toList();

        List<Map<String, Object>> orderedRows = rowPage.getContent().stream()
                .map(row -> {
                    Map<String, Object> raw = rowCellMap.getOrDefault(row.getId(), Map.of());
                    Map<String, Object> ordered = new LinkedHashMap<>();
                    for (DatasetColumnResponse col : colResponses) {
                        ordered.put(col.normalizedName(), raw.get(col.normalizedName()));
                    }
                    return ordered;
                })
                .toList();

        return new DatasetPreviewResponse(
                dataset.getId(),
                dataset.getName(),
                dataset.getRowCount(),
                rowPage.getNumber(),
                rowPage.getSize(),
                rowPage.getTotalPages(),
                dataset.getLastRefreshedAt(),
                colResponses,
                orderedRows
        );
    }

    @Transactional(readOnly = true)
    public Dataset loadAuthorizedDataset(Long datasetId, Long userId, WorkspaceRole requiredRole) {
        Dataset dataset = datasetRepository.findByIdWithDetails(datasetId)
                .orElseThrow(() -> new ResourceNotFoundException("Dataset not found"));
        accessService.requireMembership(dataset.getWorkspace().getId(), userId, requiredRole);
        return dataset;
    }

    @Transactional
    @CacheEvict(value = CacheConfig.METRIC_RESULTS_CACHE, allEntries = true)
    public void deleteDataset(Long datasetId, Long userId) {
        Dataset dataset = loadAuthorizedDataset(datasetId, userId, WorkspaceRole.EDITOR);
        Long workspaceId = dataset.getWorkspace().getId();
        String deletedName = dataset.getName();

        // Delete dependent records in strict foreign-key order using bulk JPQL deletes
        // (flush + clear prevents Hibernate orphanRemoval StaleStateException on columns)
        List<Long> metricIds = metricRepository.findIdsByDatasetId(datasetId);
        if (!metricIds.isEmpty()) {
            widgetRepository.deleteByMetricDefinitionIdIn(metricIds);
            metricRepository.deleteByDatasetId(datasetId);
        }
        cellRepository.deleteByDatasetId(datasetId);
        rowRepository.deleteByDatasetId(datasetId);
        columnRepository.deleteByDatasetId(datasetId);
        datasetRepository.deleteByIdDirect(datasetId);

        WorkspaceMember member = accessService.requireMembership(
                workspaceId,
                userId,
                WorkspaceRole.EDITOR
        );
        auditService.record(
                member.getWorkspace(),
                member.getUser(),
                AuditAction.DATASET_DELETED,
                "DATASET",
                datasetId,
                "Deleted dataset '" + deletedName + "'"
        );
    }

    private Object resolveCellDisplayValue(DatasetCell cell) {
        if (cell.getNumericValue() != null) {
            return cell.getNumericValue();
        }
        if (cell.getDateValue() != null) {
            return cell.getDateValue().toString();
        }
        if (cell.getBooleanValue() != null) {
            return cell.getBooleanValue();
        }
        return cell.getTextValue();
    }
}
