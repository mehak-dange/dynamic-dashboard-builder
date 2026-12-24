package com.dashboard.dynamicdashboard.repositories;

import com.dashboard.dynamicdashboard.entities.DatasetRow;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DatasetRowRepository extends JpaRepository<DatasetRow, Long> {

    Page<DatasetRow> findByDatasetIdOrderByRowIndexAsc(Long datasetId, Pageable pageable);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM DatasetRow r WHERE r.dataset.id = :datasetId")
    void deleteByDatasetId(@Param("datasetId") Long datasetId);
}
