package com.dashboard.dynamicdashboard.mappers;

import com.dashboard.dynamicdashboard.dto.MetricDefinitionResponse;
import com.dashboard.dynamicdashboard.dto.MetricFilterDto;
import com.dashboard.dynamicdashboard.entities.MetricDefinition;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class MetricMapper {

    private static final TypeReference<List<MetricFilterDto>> FILTER_LIST_TYPE = new TypeReference<>() {};

    private final ObjectMapper objectMapper;

    public MetricMapper(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public MetricDefinitionResponse toResponse(MetricDefinition metric) {
        return new MetricDefinitionResponse(
                metric.getId(),
                metric.getName(),
                metric.getDescription(),
                metric.getDataset().getId(),
                metric.getDataset().getName(),
                metric.getDataset().getWorkspace().getId(),
                metric.getMetricField(),
                metric.getAggregationType(),
                metric.getGroupByField(),
                deserializeFilters(metric.getFiltersJson()),
                metric.getDateField(),
                metric.getDateFrom(),
                metric.getDateTo(),
                metric.getCreatedBy().getFullName(),
                metric.getLastCalculatedAt(),
                metric.getCreatedAt(),
                metric.getUpdatedAt()
        );
    }

    public String serializeFilters(List<MetricFilterDto> filters) {
        if (filters == null || filters.isEmpty()) {
            return "[]";
        }
        try {
            return objectMapper.writeValueAsString(filters);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize metric filters", ex);
        }
    }

    public List<MetricFilterDto> deserializeFilters(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, FILTER_LIST_TYPE);
        } catch (JsonProcessingException ex) {
            return List.of();
        }
    }
}
