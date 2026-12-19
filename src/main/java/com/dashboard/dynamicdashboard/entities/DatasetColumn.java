package com.dashboard.dynamicdashboard.entities;

import com.dashboard.dynamicdashboard.enums.ColumnDataType;
import jakarta.persistence.*;

@Entity
@Table(
        name = "dataset_columns",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_dataset_col_normalized", columnNames = {"dataset_id", "normalized_name"})
        },
        indexes = {
                @Index(name = "idx_dataset_columns_dataset", columnList = "dataset_id")
        }
)
public class DatasetColumn {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "dataset_id", nullable = false)
    private Dataset dataset;

    @Column(nullable = false, length = 120)
    private String columnName;

    @Column(name = "normalized_name", nullable = false, length = 120)
    private String normalizedName;

    @Column(nullable = false)
    private int columnIndex;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ColumnDataType dataType;

    @Column(nullable = false)
    private boolean nullable;

    @Column(name = "is_numeric", nullable = false)
    private boolean numeric;

    @Column(name = "is_categorical", nullable = false)
    private boolean categorical;

    @Column(name = "is_date_compatible", nullable = false)
    private boolean dateCompatible;

    public DatasetColumn() {
    }

    public Long getId() {
        return id;
    }

    public Dataset getDataset() {
        return dataset;
    }

    public void setDataset(Dataset dataset) {
        this.dataset = dataset;
    }

    public String getColumnName() {
        return columnName;
    }

    public void setColumnName(String columnName) {
        this.columnName = columnName;
    }

    public String getNormalizedName() {
        return normalizedName;
    }

    public void setNormalizedName(String normalizedName) {
        this.normalizedName = normalizedName;
    }

    public int getColumnIndex() {
        return columnIndex;
    }

    public void setColumnIndex(int columnIndex) {
        this.columnIndex = columnIndex;
    }

    public ColumnDataType getDataType() {
        return dataType;
    }

    public void setDataType(ColumnDataType dataType) {
        this.dataType = dataType;
    }

    public boolean isNullable() {
        return nullable;
    }

    public void setNullable(boolean nullable) {
        this.nullable = nullable;
    }

    public boolean isNumeric() {
        return numeric;
    }

    public void setNumeric(boolean numeric) {
        this.numeric = numeric;
    }

    public boolean isCategorical() {
        return categorical;
    }

    public void setCategorical(boolean categorical) {
        this.categorical = categorical;
    }

    public boolean isDateCompatible() {
        return dateCompatible;
    }

    public void setDateCompatible(boolean dateCompatible) {
        this.dateCompatible = dateCompatible;
    }
}
