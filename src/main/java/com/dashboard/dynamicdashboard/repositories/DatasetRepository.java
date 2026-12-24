package com.dashboard.dynamicdashboard.repositories;

import com.dashboard.dynamicdashboard.entities.Dataset;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DatasetRepository extends JpaRepository<Dataset, Long> {

    @EntityGraph(attributePaths = {"columns", "uploadedBy"})
    List<Dataset> findByWorkspaceIdOrderByCreatedAtDesc(Long workspaceId);

    @EntityGraph(attributePaths = {"columns", "uploadedBy", "workspace"})
    @Query("SELECT d FROM Dataset d WHERE d.id = :id")
    Optional<Dataset> findByIdWithDetails(@Param("id") Long id);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM Dataset d WHERE d.id = :datasetId")
    void deleteByIdDirect(@Param("datasetId") Long datasetId);

    long countByWorkspaceId(Long workspaceId);
}
