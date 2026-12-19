package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.AddMemberRequest;
import com.dashboard.dynamicdashboard.dto.UpdateMemberRoleRequest;
import com.dashboard.dynamicdashboard.dto.WorkspaceMemberResponse;
import com.dashboard.dynamicdashboard.dto.WorkspaceOverviewResponse;
import com.dashboard.dynamicdashboard.dto.WorkspaceRequest;
import com.dashboard.dynamicdashboard.dto.WorkspaceResponse;
import com.dashboard.dynamicdashboard.security.CustomUserDetails;
import com.dashboard.dynamicdashboard.services.WorkspaceService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/workspaces")
public class WorkspaceController {

    private final WorkspaceService workspaceService;

    public WorkspaceController(WorkspaceService workspaceService) {
        this.workspaceService = workspaceService;
    }

    @PostMapping
    public ResponseEntity<WorkspaceResponse> createWorkspace(
            @Valid @RequestBody WorkspaceRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(workspaceService.createWorkspace(request, currentUser.getId()));
    }

    @GetMapping
    public ResponseEntity<List<WorkspaceResponse>> getWorkspaces(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(workspaceService.getUserWorkspaces(currentUser.getId()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<WorkspaceResponse> getWorkspace(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(workspaceService.getWorkspaceById(id, currentUser.getId()));
    }

    @GetMapping("/{id}/overview")
    public ResponseEntity<WorkspaceOverviewResponse> getWorkspaceOverview(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(workspaceService.getWorkspaceOverview(id, currentUser.getId()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<WorkspaceResponse> updateWorkspace(
            @PathVariable Long id,
            @Valid @RequestBody WorkspaceRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(workspaceService.updateWorkspace(id, request, currentUser.getId()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteWorkspace(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        workspaceService.deleteWorkspace(id, currentUser.getId());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/members")
    public ResponseEntity<List<WorkspaceMemberResponse>> getMembers(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(workspaceService.getMembers(id, currentUser.getId()));
    }

    @PostMapping("/{id}/members")
    public ResponseEntity<WorkspaceMemberResponse> addMember(
            @PathVariable Long id,
            @Valid @RequestBody AddMemberRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(workspaceService.addMember(id, request, currentUser.getId()));
    }

    @PutMapping("/{id}/members/{memberId}")
    public ResponseEntity<WorkspaceMemberResponse> updateMemberRole(
            @PathVariable Long id,
            @PathVariable Long memberId,
            @Valid @RequestBody UpdateMemberRoleRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(workspaceService.updateMemberRole(id, memberId, request, currentUser.getId()));
    }

    @DeleteMapping("/{id}/members/{memberId}")
    public ResponseEntity<Void> removeMember(
            @PathVariable Long id,
            @PathVariable Long memberId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        workspaceService.removeMember(id, memberId, currentUser.getId());
        return ResponseEntity.noContent().build();
    }
}
