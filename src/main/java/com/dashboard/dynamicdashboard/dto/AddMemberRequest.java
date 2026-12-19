package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.Locale;

public record AddMemberRequest(
        @NotBlank(message = "Member email is required")
        @Email(message = "Please provide a valid email address")
        String email,

        @NotNull(message = "Role is required")
        WorkspaceRole role
) {
    public AddMemberRequest {
        email = email == null ? null : email.trim().toLowerCase(Locale.ROOT);
    }
}
