package com.dashboard.dynamicdashboard.repositories;

import com.dashboard.dynamicdashboard.entities.Workspace;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkspaceRepository extends JpaRepository<Workspace, Long> {
}
