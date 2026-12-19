package com.dashboard.dynamicdashboard.entities;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(
        name = "dataset_cells",
        indexes = {
                @Index(name = "idx_cells_dataset_column", columnList = "dataset_id, column_id"),
                @Index(name = "idx_cells_row", columnList = "row_id"),
                @Index(name = "idx_cells_dataset_col_num", columnList = "dataset_id, column_id, numeric_value"),
                @Index(name = "idx_cells_dataset_col_date", columnList = "dataset_id, column_id, date_value")
        }
)
public class DatasetCell {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "row_id", nullable = false)
    private DatasetRow row;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "dataset_id", nullable = false)
    private Dataset dataset;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "column_id", nullable = false)
    private DatasetColumn column;

    @Column(name = "text_value", length = 1000)
    private String textValue;

    @Column(name = "numeric_value", precision = 19, scale = 4)
    private BigDecimal numericValue;

    @Column(name = "date_value")
    private LocalDate dateValue;

    @Column(name = "boolean_value")
    private Boolean booleanValue;

    public DatasetCell() {
    }

    public Long getId() {
        return id;
    }

    public DatasetRow getRow() {
        return row;
    }

    public void setRow(DatasetRow row) {
        this.row = row;
    }

    public Dataset getDataset() {
        return dataset;
    }

    public void setDataset(Dataset dataset) {
        this.dataset = dataset;
    }

    public DatasetColumn getColumn() {
        return column;
    }

    public void setColumn(DatasetColumn column) {
        this.column = column;
    }

    public String getTextValue() {
        return textValue;
    }

    public void setTextValue(String textValue) {
        this.textValue = textValue;
    }

    public BigDecimal getNumericValue() {
        return numericValue;
    }

    public void setNumericValue(BigDecimal numericValue) {
        this.numericValue = numericValue;
    }

    public LocalDate getDateValue() {
        return dateValue;
    }

    public void setDateValue(LocalDate dateValue) {
        this.dateValue = dateValue;
    }

    public Boolean getBooleanValue() {
        return booleanValue;
    }

    public void setBooleanValue(Boolean booleanValue) {
        this.booleanValue = booleanValue;
    }
}
