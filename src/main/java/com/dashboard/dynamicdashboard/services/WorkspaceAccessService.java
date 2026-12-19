package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.entities.User;
import com.dashboard.dynamicdashboard.entities.Workspace;
import com.dashboard.dynamicdashboard.entities.WorkspaceMember;
import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import com.dashboard.dynamicdashboard.exceptions.ResourceNotFoundException;
import com.dashboard.dynamicdashboard.repositories.WorkspaceMemberRepository;
import com.dashboard.dynamicdashboard.repositories.WorkspaceRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Centralized server-side RBAC guard for all workspace-scoped resources.
 */
@Service
public class WorkspaceAccessService {

    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository memberRepository;

    public WorkspaceAccessService(
            WorkspaceRepository workspaceRepository,
            WorkspaceMemberRepository memberRepository) {
        this.workspaceRepository = workspaceRepository;
        this.memberRepository = memberRepository;
    }

    @Transactional(readOnly = true)
    public WorkspaceMember requireMembership(Long workspaceId, Long userId, WorkspaceRole minimumRole) {
        if (!workspaceRepository.existsById(workspaceId)) {
            throw new ResourceNotFoundException("Workspace not found");
        }

        WorkspaceMember member = memberRepository.findByWorkspaceIdAndUserId(workspaceId, userId)
                .orElseThrow(() -> new AccessDeniedException("You do not have access to this workspace"));

        if (!member.getRole().hasAtLeast(minimumRole)) {
            throw new AccessDeniedException(
                    "Insufficient workspace permissions. Required role: " + minimumRole
            );
        }

        return member;
    }

    public Workspace requireWorkspace(Long workspaceId, Long userId, WorkspaceRole minimumRole) {
        return requireMembership(workspaceId, userId, minimumRole).getWorkspace();
    }

    public User requireActor(WorkspaceMember member) {
        return member.getUser();
    }
}
