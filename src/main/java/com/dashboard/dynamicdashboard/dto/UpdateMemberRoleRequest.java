package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import jakarta.validation.constraints.NotNull;

public record UpdateMemberRoleRequest(
        @NotNull(message = "Role is required")
        WorkspaceRole role
) {
}
