package com.dashboard.dynamicdashboard.repositories;

import com.dashboard.dynamicdashboard.entities.Dashboard;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DashboardRepository extends JpaRepository<Dashboard, Long> {

    @EntityGraph(attributePaths = {"createdBy", "widgets"})
    List<Dashboard> findByWorkspaceIdOrderByUpdatedAtDesc(Long workspaceId);

    @EntityGraph(attributePaths = {"createdBy", "workspace"})
    @Query("SELECT d FROM Dashboard d WHERE d.id = :id")
    Optional<Dashboard> findByIdWithWorkspace(@Param("id") Long id);

    long countByWorkspaceId(Long workspaceId);

    @Modifying
    @Query("DELETE FROM Dashboard d WHERE d.workspace.id = :workspaceId")
    void deleteByWorkspaceId(@Param("workspaceId") Long workspaceId);
}
