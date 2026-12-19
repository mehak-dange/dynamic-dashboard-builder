package com.dashboard.dynamicdashboard.enums;

/**
 * Global application roles used for Spring Security authorization.
 * Public registration always assigns {@link #USER}; {@link #ADMIN} must never be self-assigned.
 */
public enum Role {
    USER,
    ADMIN
}
