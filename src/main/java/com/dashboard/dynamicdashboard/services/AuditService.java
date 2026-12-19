package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.dto.AuditLogResponse;
import com.dashboard.dynamicdashboard.dto.PagedResponse;
import com.dashboard.dynamicdashboard.entities.AuditLog;
import com.dashboard.dynamicdashboard.entities.User;
import com.dashboard.dynamicdashboard.entities.Workspace;
import com.dashboard.dynamicdashboard.enums.AuditAction;
import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import com.dashboard.dynamicdashboard.mappers.AuditLogMapper;
import com.dashboard.dynamicdashboard.repositories.AuditLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditService {

    private final AuditLogRepository auditLogRepository;
    private final AuditLogMapper auditLogMapper;
    private final WorkspaceAccessService workspaceAccessService;

    public AuditService(
            AuditLogRepository auditLogRepository,
            AuditLogMapper auditLogMapper,
            WorkspaceAccessService workspaceAccessService) {
        this.auditLogRepository = auditLogRepository;
        this.auditLogMapper = auditLogMapper;
        this.workspaceAccessService = workspaceAccessService;
    }

    @Transactional
    public void record(
            Workspace workspace,
            User actor,
            AuditAction action,
            String entityType,
            Long entityId,
            String description) {

        AuditLog entry = new AuditLog();
        entry.setWorkspace(workspace);
        entry.setActor(actor);
        entry.setAction(action);
        entry.setEntityType(entityType);
        entry.setEntityId(entityId);
        entry.setDescription(description);
        auditLogRepository.save(entry);
    }

    @Transactional(readOnly = true)
    public PagedResponse<AuditLogResponse> getWorkspaceAuditLogs(
            Long workspaceId,
            Long userId,
            int page,
            int size) {

        workspaceAccessService.requireMembership(workspaceId, userId, WorkspaceRole.VIEWER);

        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        Page<AuditLog> results = auditLogRepository.findByWorkspaceIdOrderByCreatedAtDesc(
                workspaceId,
                PageRequest.of(safePage, safeSize)
        );

        return new PagedResponse<>(
                results.getContent().stream().map(auditLogMapper::toResponse).toList(),
                results.getNumber(),
                results.getSize(),
                results.getTotalElements(),
                results.getTotalPages()
        );
    }
}
