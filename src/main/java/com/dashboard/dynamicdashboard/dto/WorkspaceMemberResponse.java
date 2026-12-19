package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import java.time.LocalDateTime;

public record WorkspaceMemberResponse(
        Long id,
        Long userId,
        String fullName,
        String email,
        WorkspaceRole role,
        LocalDateTime joinedAt
) {
}
