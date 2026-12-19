package com.dashboard.dynamicdashboard.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record DashboardRequest(
        @NotNull(message = "Workspace ID is required")
        Long workspaceId,

        @NotBlank(message = "Dashboard name is required")
        @Size(min = 2, max = 150, message = "Dashboard name must be between 2 and 150 characters")
        String name,

        @Size(max = 500, message = "Description must not exceed 500 characters")
        String description,

        @Size(max = 4000, message = "Layout configuration is too large")
        String layoutConfig
) {
    public DashboardRequest {
        name = name == null ? null : name.trim();
        description = description == null ? null : description.trim();
    }
}
