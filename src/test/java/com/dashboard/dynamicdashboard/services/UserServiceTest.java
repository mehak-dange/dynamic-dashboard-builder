package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.dto.RegisterRequest;
import com.dashboard.dynamicdashboard.dto.UserResponse;
import com.dashboard.dynamicdashboard.entities.User;
import com.dashboard.dynamicdashboard.enums.Role;
import com.dashboard.dynamicdashboard.exceptions.DuplicateEmailException;
import com.dashboard.dynamicdashboard.exceptions.ResourceNotFoundException;
import com.dashboard.dynamicdashboard.mappers.UserMapper;
import com.dashboard.dynamicdashboard.repositories.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    private UserService userService;

    @BeforeEach
    void setUp() {
        userService = new UserService(userRepository, passwordEncoder, new UserMapper());
    }

    @Test
    void registerUser_normalizesEmailHashesPasswordAndAssignsDefaultUserRole() {
        RegisterRequest request = new RegisterRequest(
                "  Mehak Dange  ",
                "  Mehak.Dange@Example.COM ",
                "StrongPass123"
        );

        when(userRepository.existsByEmail("mehak.dange@example.com")).thenReturn(false);
        when(passwordEncoder.encode("StrongPass123")).thenReturn("$2a$10$hashedPassword");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UserResponse response = userService.registerUser(request);

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCaptor.capture());

        User saved = userCaptor.getValue();
        assertThat(saved.getFullName()).isEqualTo("Mehak Dange");
        assertThat(saved.getEmail()).isEqualTo("mehak.dange@example.com");
        assertThat(saved.getPasswordHash()).isEqualTo("$2a$10$hashedPassword");
        assertThat(saved.getRole()).isEqualTo(Role.USER);
        assertThat(saved.isEnabled()).isTrue();

        assertThat(response.email()).isEqualTo("mehak.dange@example.com");
        assertThat(response.fullName()).isEqualTo("Mehak Dange");
        assertThat(response.role()).isEqualTo(Role.USER);
        assertThat(response.enabled()).isTrue();
    }

    @Test
    void registerUser_throwsDuplicateEmailExceptionWhenNormalizedEmailExists() {
        RegisterRequest request = new RegisterRequest(
                "Mehak Dange",
                "  MEHAK@example.com  ",
                "StrongPass123"
        );

        when(userRepository.existsByEmail("mehak@example.com")).thenReturn(true);

        assertThatThrownBy(() -> userService.registerUser(request))
                .isInstanceOf(DuplicateEmailException.class)
                .hasMessage("An account with this email already exists");

        verify(userRepository, never()).save(any());
        verify(passwordEncoder, never()).encode(any());
    }

    @Test
    void getUserById_throwsResourceNotFoundWhenMissing() {
        when(userRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> userService.getUserById(99L))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessage("User not found");
    }
}
