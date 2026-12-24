package com.dashboard.dynamicdashboard.repositories;

import com.dashboard.dynamicdashboard.entities.MetricDefinition;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MetricDefinitionRepository extends JpaRepository<MetricDefinition, Long> {

    @EntityGraph(attributePaths = {"dataset", "createdBy"})
    List<MetricDefinition> findByDatasetIdOrderByUpdatedAtDesc(Long datasetId);

    @EntityGraph(attributePaths = {"dataset", "dataset.workspace", "dataset.columns", "createdBy"})
    @Query("SELECT m FROM MetricDefinition m WHERE m.id = :id")
    Optional<MetricDefinition> findByIdWithDetails(@Param("id") Long id);

    @EntityGraph(attributePaths = {"dataset", "createdBy"})
    @Query("SELECT m FROM MetricDefinition m WHERE m.dataset.workspace.id = :workspaceId ORDER BY m.updatedAt DESC")
    List<MetricDefinition> findByWorkspaceIdOrderByUpdatedAtDesc(@Param("workspaceId") Long workspaceId);

    @Query("SELECT m.id FROM MetricDefinition m WHERE m.dataset.id = :datasetId")
    List<Long> findIdsByDatasetId(@Param("datasetId") Long datasetId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM MetricDefinition m WHERE m.dataset.id = :datasetId")
    void deleteByDatasetId(@Param("datasetId") Long datasetId);
}
