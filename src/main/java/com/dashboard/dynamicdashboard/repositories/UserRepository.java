package com.dashboard.dynamicdashboard.repositories;

import com.dashboard.dynamicdashboard.entities.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
//JpaRepository - Provides ready-made database operations
public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);
}