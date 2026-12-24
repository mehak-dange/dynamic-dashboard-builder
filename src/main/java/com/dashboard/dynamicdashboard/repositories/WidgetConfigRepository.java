package com.dashboard.dynamicdashboard.repositories;

import com.dashboard.dynamicdashboard.entities.WidgetConfig;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface WidgetConfigRepository extends JpaRepository<WidgetConfig, Long> {

    @EntityGraph(attributePaths = {"metricDefinition", "metricDefinition.dataset"})
    List<WidgetConfig> findByDashboardIdOrderByPosYAscPosXAscIdAsc(Long dashboardId);

    @EntityGraph(attributePaths = {"dashboard", "dashboard.workspace", "metricDefinition"})
    @Query("SELECT w FROM WidgetConfig w WHERE w.id = :id")
    Optional<WidgetConfig> findByIdWithDetails(@Param("id") Long id);

    @Modifying
    @Query("DELETE FROM WidgetConfig w WHERE w.dashboard.id = :dashboardId")
    void deleteByDashboardId(@Param("dashboardId") Long dashboardId);

    @Modifying
    @Query("DELETE FROM WidgetConfig w WHERE w.metricDefinition.id = :metricId")
    void deleteByMetricDefinitionId(@Param("metricId") Long metricId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM WidgetConfig w WHERE w.metricDefinition.id IN :metricIds")
    void deleteByMetricDefinitionIdIn(@Param("metricIds") List<Long> metricIds);

    @Modifying
    @Query("DELETE FROM WidgetConfig w WHERE w.dashboard.id IN (SELECT d.id FROM Dashboard d WHERE d.workspace.id = :workspaceId)")
    void deleteByWorkspaceId(@Param("workspaceId") Long workspaceId);
}
