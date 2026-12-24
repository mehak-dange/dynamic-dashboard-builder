package com.dashboard.dynamicdashboard.repositories;

import com.dashboard.dynamicdashboard.entities.DatasetColumn;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface DatasetColumnRepository extends JpaRepository<DatasetColumn, Long> {

    List<DatasetColumn> findByDatasetIdOrderByColumnIndexAsc(Long datasetId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM DatasetColumn c WHERE c.dataset.id = :datasetId")
    void deleteByDatasetId(@Param("datasetId") Long datasetId);
}
