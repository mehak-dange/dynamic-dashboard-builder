package com.dashboard.dynamicdashboard.mappers;

import com.dashboard.dynamicdashboard.dto.AuditLogResponse;
import com.dashboard.dynamicdashboard.entities.AuditLog;
import org.springframework.stereotype.Component;

@Component
public class AuditLogMapper {

    public AuditLogResponse toResponse(AuditLog log) {
        return new AuditLogResponse(
                log.getId(),
                log.getWorkspace().getId(),
                log.getActor().getId(),
                log.getActor().getFullName(),
                log.getActor().getEmail(),
                log.getAction(),
                log.getEntityType(),
                log.getEntityId(),
                log.getDescription(),
                log.getCreatedAt()
        );
    }
}
