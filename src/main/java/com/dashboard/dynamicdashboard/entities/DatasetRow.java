package com.dashboard.dynamicdashboard.entities;

import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(
        name = "dataset_rows",
        indexes = {
                @Index(name = "idx_dataset_rows_dataset_idx", columnList = "dataset_id, row_index")
        }
)
public class DatasetRow {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "dataset_id", nullable = false)
    private Dataset dataset;

    @Column(name = "row_index", nullable = false)
    private int rowIndex;

    @OneToMany(mappedBy = "row", fetch = FetchType.LAZY)
    private List<DatasetCell> cells = new ArrayList<>();

    public DatasetRow() {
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

    public int getRowIndex() {
        return rowIndex;
    }

    public void setRowIndex(int rowIndex) {
        this.rowIndex = rowIndex;
    }

    public List<DatasetCell> getCells() {
        return cells;
    }
}
