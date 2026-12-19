package com.dashboard.dynamicdashboard.mappers;

import com.dashboard.dynamicdashboard.dto.DatasetColumnResponse;
import com.dashboard.dynamicdashboard.dto.DatasetResponse;
import com.dashboard.dynamicdashboard.entities.Dataset;
import com.dashboard.dynamicdashboard.entities.DatasetColumn;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class DatasetMapper {

    public DatasetColumnResponse toColumnResponse(DatasetColumn col) {
        return new DatasetColumnResponse(
                col.getId(),
                col.getColumnName(),
                col.getNormalizedName(),
                col.getColumnIndex(),
                col.getDataType(),
                col.isNullable(),
                col.isNumeric(),
                col.isCategorical(),
                col.isDateCompatible()
        );
    }

    public DatasetResponse toResponse(Dataset dataset) {
        List<DatasetColumnResponse> cols = dataset.getColumns().stream()
                .map(this::toColumnResponse)
                .toList();

        return new DatasetResponse(
                dataset.getId(),
                dataset.getName(),
                dataset.getDescription(),
                dataset.getOriginalFileName(),
                dataset.getFileSizeBytes(),
                dataset.getWorkspace().getId(),
                dataset.getUploadedBy().getId(),
                dataset.getUploadedBy().getFullName(),
                dataset.getRowCount(),
                dataset.getColumnCount(),
                cols,
                dataset.getLastRefreshedAt(),
                dataset.getCreatedAt(),
                dataset.getUpdatedAt()
        );
    }
}
