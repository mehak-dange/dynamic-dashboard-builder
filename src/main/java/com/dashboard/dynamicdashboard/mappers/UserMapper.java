package com.dashboard.dynamicdashboard.mappers;

import com.dashboard.dynamicdashboard.dto.UserResponse;
import com.dashboard.dynamicdashboard.entities.User;
import org.springframework.stereotype.Component;

/**
 * Maps {@link User} JPA entities to safe API response DTOs without exposing password hashes.
 */
@Component
public class UserMapper {

    public UserResponse toResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole(),
                user.isEnabled(),
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }
}
