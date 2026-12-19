package com.dashboard.dynamicdashboard.mappers;

import com.dashboard.dynamicdashboard.dto.WorkspaceMemberResponse;
import com.dashboard.dynamicdashboard.dto.WorkspaceResponse;
import com.dashboard.dynamicdashboard.entities.Workspace;
import com.dashboard.dynamicdashboard.entities.WorkspaceMember;
import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import org.springframework.stereotype.Component;

@Component
public class WorkspaceMapper {

    public WorkspaceResponse toResponse(Workspace workspace, WorkspaceRole currentUserRole) {
        return new WorkspaceResponse(
                workspace.getId(),
                workspace.getName(),
                workspace.getDescription(),
                workspace.getOwner().getId(),
                workspace.getOwner().getFullName(),
                currentUserRole,
                workspace.getCreatedAt(),
                workspace.getUpdatedAt()
        );
    }

    public WorkspaceMemberResponse toMemberResponse(WorkspaceMember member) {
        return new WorkspaceMemberResponse(
                member.getId(),
                member.getUser().getId(),
                member.getUser().getFullName(),
                member.getUser().getEmail(),
                member.getRole(),
                member.getJoinedAt()
        );
    }
}
