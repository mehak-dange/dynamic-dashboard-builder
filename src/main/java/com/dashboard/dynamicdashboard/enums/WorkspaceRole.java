package com.dashboard.dynamicdashboard.enums;

public enum WorkspaceRole {
    VIEWER(1),
    EDITOR(2),
    ADMIN(3),
    OWNER(4);

    private final int level;

    WorkspaceRole(int level) {
        this.level = level;
    }

    public boolean hasAtLeast(WorkspaceRole required) {
        return this.level >= required.level;
    }
}
