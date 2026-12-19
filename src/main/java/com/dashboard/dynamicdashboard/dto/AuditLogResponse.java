package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.AuditAction;
import java.time.LocalDateTime;

public record AuditLogResponse(
        Long id,
        Long workspaceId,
        Long actorId,
        String actorName,
        String actorEmail,
        AuditAction action,
        String entityType,
        Long entityId,
        String description,
        LocalDateTime createdAt
) {
}
