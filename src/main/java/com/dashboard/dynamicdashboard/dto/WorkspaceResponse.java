package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import java.time.LocalDateTime;

public record WorkspaceResponse(
        Long id,
        String name,
        String description,
        Long ownerId,
        String ownerName,
        WorkspaceRole currentUserRole,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
