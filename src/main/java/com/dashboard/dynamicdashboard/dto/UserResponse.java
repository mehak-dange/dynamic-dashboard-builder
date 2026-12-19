package com.dashboard.dynamicdashboard.dto;

import com.dashboard.dynamicdashboard.enums.Role;
import java.time.LocalDateTime;

public record UserResponse(
        Long id,
        String fullName,
        String email,
        Role role,
        boolean enabled,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
