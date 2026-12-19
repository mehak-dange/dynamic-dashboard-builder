package com.dashboard.dynamicdashboard.security;

import com.dashboard.dynamicdashboard.config.JwtProperties;
import com.dashboard.dynamicdashboard.entities.User;
import com.dashboard.dynamicdashboard.enums.Role;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.util.Date;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String SECRET = "insightforge-unit-test-secret-key-with-at-least-32-chars";

    private JwtService jwtService;
    private CustomUserDetails userDetails;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(new JwtProperties(SECRET, 3600_000L));

        User user = new User();
        ReflectionTestUtils.setField(user, "id", 1L);
        user.setFullName("Test User");
        user.setEmail("test@insightforge.io");
        user.setPasswordHash("hashed");
        user.setRole(Role.USER);
        user.setEnabled(true);

        userDetails = new CustomUserDetails(user);
    }

    @Test
    void generateAndValidateToken_succeedsForMatchingUser() {
        String token = jwtService.generateToken(userDetails);

        assertThat(token).isNotBlank();
        assertThat(jwtService.extractUsername(token)).isEqualTo("test@insightforge.io");
        assertThat(jwtService.isTokenValid(token, userDetails)).isTrue();
    }

    @Test
    void isTokenValid_returnsFalseWhenTamperedOrWrongUser() {
        String token = jwtService.generateToken(userDetails);
        String tampered = token.substring(0, token.length() - 2) + "xx";

        User other = new User();
        ReflectionTestUtils.setField(other, "id", 2L);
        other.setEmail("other@insightforge.io");
        other.setPasswordHash("hashed");
        other.setRole(Role.USER);
        other.setEnabled(true);

        assertThat(jwtService.isTokenValid(tampered, userDetails)).isFalse();
        assertThat(jwtService.isTokenValid(token, new CustomUserDetails(other))).isFalse();
    }

    @Test
    void isTokenValid_returnsFalseForExpiredToken() {
        String expiredToken = Jwts.builder()
                .subject(userDetails.getUsername())
                .issuedAt(new Date(System.currentTimeMillis() - 10_000L))
                .expiration(new Date(System.currentTimeMillis() - 5_000L))
                .signWith(Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8)), Jwts.SIG.HS256)
                .compact();

        assertThat(jwtService.isTokenValid(expiredToken, userDetails)).isFalse();
    }

    @Test
    void constructor_rejectsShortSecret() {
        assertThatThrownBy(() -> new JwtService(new JwtProperties("too-short", 3600_000L)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("at least 32 bytes");
    }
}
