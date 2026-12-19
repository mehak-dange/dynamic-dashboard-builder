package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.dto.*;
import com.dashboard.dynamicdashboard.entities.Dataset;
import com.dashboard.dynamicdashboard.entities.User;
import com.dashboard.dynamicdashboard.entities.Workspace;
import com.dashboard.dynamicdashboard.entities.WorkspaceMember;
import com.dashboard.dynamicdashboard.enums.AuditAction;
import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import com.dashboard.dynamicdashboard.exceptions.BadRequestException;
import com.dashboard.dynamicdashboard.exceptions.ResourceNotFoundException;
import com.dashboard.dynamicdashboard.mappers.DashboardMapper;
import com.dashboard.dynamicdashboard.mappers.WorkspaceMapper;
import com.dashboard.dynamicdashboard.repositories.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;

@Service
public class WorkspaceService {

    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository memberRepository;
    private final UserRepository userRepository;
    private final WorkspaceAccessService accessService;
    private final AuditService auditService;
    private final AuditLogRepository auditLogRepository;
    private final DatasetRepository datasetRepository;
    private final DatasetColumnRepository columnRepository;
    private final DatasetRowRepository rowRepository;
    private final DatasetCellRepository cellRepository;
    private final MetricDefinitionRepository metricRepository;
    private final DashboardRepository dashboardRepository;
    private final WidgetConfigRepository widgetRepository;
    private final WorkspaceMapper workspaceMapper;
    private final DashboardMapper dashboardMapper;

    public WorkspaceService(
            WorkspaceRepository workspaceRepository,
            WorkspaceMemberRepository memberRepository,
            UserRepository userRepository,
            WorkspaceAccessService accessService,
            AuditService auditService,
            AuditLogRepository auditLogRepository,
            DatasetRepository datasetRepository,
            DatasetColumnRepository columnRepository,
            DatasetRowRepository rowRepository,
            DatasetCellRepository cellRepository,
            MetricDefinitionRepository metricRepository,
            DashboardRepository dashboardRepository,
            WidgetConfigRepository widgetRepository,
            WorkspaceMapper workspaceMapper,
            DashboardMapper dashboardMapper) {
        this.workspaceRepository = workspaceRepository;
        this.memberRepository = memberRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
        this.auditService = auditService;
        this.auditLogRepository = auditLogRepository;
        this.datasetRepository = datasetRepository;
        this.columnRepository = columnRepository;
        this.rowRepository = rowRepository;
        this.cellRepository = cellRepository;
        this.metricRepository = metricRepository;
        this.dashboardRepository = dashboardRepository;
        this.widgetRepository = widgetRepository;
        this.workspaceMapper = workspaceMapper;
        this.dashboardMapper = dashboardMapper;
    }

    @Transactional
    public WorkspaceResponse createWorkspace(WorkspaceRequest request, Long userId) {
        User owner = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Authenticated user not found"));

        Workspace workspace = new Workspace();
        workspace.setName(request.name());
        workspace.setDescription(request.description());
        workspace.setOwner(owner);
        Workspace saved = workspaceRepository.save(workspace);

        WorkspaceMember ownerMember = new WorkspaceMember();
        ownerMember.setWorkspace(saved);
        ownerMember.setUser(owner);
        ownerMember.setRole(WorkspaceRole.OWNER);
        memberRepository.save(ownerMember);

        auditService.record(
                saved,
                owner,
                AuditAction.WORKSPACE_CREATED,
                "WORKSPACE",
                saved.getId(),
                "Created workspace '" + saved.getName() + "'"
        );

        return workspaceMapper.toResponse(saved, WorkspaceRole.OWNER);
    }

    @Transactional(readOnly = true)
    public List<WorkspaceResponse> getUserWorkspaces(Long userId) {
        return memberRepository.findAllByUserIdWithWorkspace(userId).stream()
                .map(member -> workspaceMapper.toResponse(member.getWorkspace(), member.getRole()))
                .toList();
    }

    @Transactional(readOnly = true)
    public WorkspaceResponse getWorkspaceById(Long workspaceId, Long userId) {
        WorkspaceMember member = accessService.requireMembership(workspaceId, userId, WorkspaceRole.VIEWER);
        return workspaceMapper.toResponse(member.getWorkspace(), member.getRole());
    }

    @Transactional
    public WorkspaceResponse updateWorkspace(Long workspaceId, WorkspaceRequest request, Long userId) {
        WorkspaceMember member = accessService.requireMembership(workspaceId, userId, WorkspaceRole.ADMIN);
        Workspace workspace = member.getWorkspace();
        workspace.setName(request.name());
        workspace.setDescription(request.description());
        Workspace saved = workspaceRepository.save(workspace);

        auditService.record(
                saved,
                member.getUser(),
                AuditAction.WORKSPACE_UPDATED,
                "WORKSPACE",
                saved.getId(),
                "Updated workspace '" + saved.getName() + "'"
        );

        return workspaceMapper.toResponse(saved, member.getRole());
    }

    @Transactional(readOnly = true)
    public WorkspaceOverviewResponse getWorkspaceOverview(Long workspaceId, Long userId) {
        accessService.requireMembership(workspaceId, userId, WorkspaceRole.VIEWER);

        int totalWorkspaces = memberRepository.findAllByUserIdWithWorkspace(userId).size();
        List<Dataset> datasets = datasetRepository.findByWorkspaceIdOrderByCreatedAtDesc(workspaceId);
        List<DashboardResponse> dashboards = dashboardRepository.findByWorkspaceIdOrderByUpdatedAtDesc(workspaceId)
                .stream()
                .map(dashboardMapper::toSummaryResponse)
                .toList();
        int totalMetrics = metricRepository.findByWorkspaceIdOrderByUpdatedAtDesc(workspaceId).size();

        LocalDateTime latestRefresh = datasets.stream()
                .map(Dataset::getLastRefreshedAt)
                .filter(Objects::nonNull)
                .max(LocalDateTime::compareTo)
                .orElse(null);

        List<AuditLogResponse> recentActivity = auditService.getWorkspaceAuditLogs(workspaceId, userId, 0, 8).content();

        return new WorkspaceOverviewResponse(
                totalWorkspaces,
                datasets.size(),
                dashboards.size(),
                totalMetrics,
                latestRefresh,
                dashboards.stream().limit(4).toList(),
                recentActivity
        );
    }

    @Transactional
    public void deleteWorkspace(Long workspaceId, Long userId) {
        WorkspaceMember member = accessService.requireMembership(workspaceId, userId, WorkspaceRole.OWNER);
        Workspace workspace = member.getWorkspace();

        widgetRepository.deleteByWorkspaceId(workspaceId);
        dashboardRepository.deleteByWorkspaceId(workspaceId);

        List<Dataset> datasets = datasetRepository.findByWorkspaceIdOrderByCreatedAtDesc(workspaceId);
        for (Dataset ds : datasets) {
            metricRepository.deleteByDatasetId(ds.getId());
            cellRepository.deleteByDatasetId(ds.getId());
            rowRepository.deleteByDatasetId(ds.getId());
            columnRepository.deleteByDatasetId(ds.getId());
        }
        datasetRepository.deleteAll(datasets);

        auditLogRepository.deleteByWorkspaceId(workspaceId);
        memberRepository.deleteByWorkspaceId(workspaceId);
        workspaceRepository.deleteById(workspaceId);
    }

    @Transactional(readOnly = true)
    public List<WorkspaceMemberResponse> getMembers(Long workspaceId, Long userId) {
        accessService.requireMembership(workspaceId, userId, WorkspaceRole.VIEWER);
        return memberRepository.findAllByWorkspaceIdWithUser(workspaceId).stream()
                .map(workspaceMapper::toMemberResponse)
                .toList();
    }

    @Transactional
    public WorkspaceMemberResponse addMember(Long workspaceId, AddMemberRequest request, Long actorUserId) {
        WorkspaceMember actorMember = accessService.requireMembership(workspaceId, actorUserId, WorkspaceRole.ADMIN);
        if (request.role() == WorkspaceRole.OWNER) {
            throw new BadRequestException("Cannot assign OWNER role via member invitation");
        }

        User targetUser = userRepository.findByEmail(request.email())
                .orElseThrow(() -> new ResourceNotFoundException("No registered user found with email: " + request.email()));

        if (memberRepository.existsByWorkspaceIdAndUserId(workspaceId, targetUser.getId())) {
            throw new BadRequestException("User is already a member of this workspace");
        }

        WorkspaceMember newMember = new WorkspaceMember();
        newMember.setWorkspace(actorMember.getWorkspace());
        newMember.setUser(targetUser);
        newMember.setRole(request.role());
        WorkspaceMember saved = memberRepository.save(newMember);

        auditService.record(
                actorMember.getWorkspace(),
                actorMember.getUser(),
                AuditAction.MEMBER_ADDED,
                "WORKSPACE_MEMBER",
                saved.getId(),
                "Added " + targetUser.getEmail() + " with role " + request.role()
        );

        return workspaceMapper.toMemberResponse(saved);
    }

    @Transactional
    public WorkspaceMemberResponse updateMemberRole(
            Long workspaceId,
            Long memberId,
            UpdateMemberRoleRequest request,
            Long actorUserId) {

        WorkspaceMember actorMember = accessService.requireMembership(workspaceId, actorUserId, WorkspaceRole.ADMIN);
        if (request.role() == WorkspaceRole.OWNER) {
            throw new BadRequestException("Cannot promote a member to OWNER");
        }

        WorkspaceMember target = memberRepository.findByIdAndWorkspaceId(memberId, workspaceId)
                .orElseThrow(() -> new ResourceNotFoundException("Workspace member not found"));

        if (target.getRole() == WorkspaceRole.OWNER) {
            throw new BadRequestException("Workspace owner role cannot be modified");
        }
        if (target.getUser().getId().equals(actorUserId) && actorMember.getRole() != WorkspaceRole.OWNER) {
            throw new BadRequestException("Admins cannot modify their own role");
        }

        WorkspaceRole oldRole = target.getRole();
        target.setRole(request.role());
        WorkspaceMember saved = memberRepository.save(target);

        auditService.record(
                actorMember.getWorkspace(),
                actorMember.getUser(),
                AuditAction.MEMBER_ROLE_UPDATED,
                "WORKSPACE_MEMBER",
                saved.getId(),
                "Changed role for " + target.getUser().getEmail() + " from " + oldRole + " to " + request.role()
        );

        return workspaceMapper.toMemberResponse(saved);
    }

    @Transactional
    public void removeMember(Long workspaceId, Long memberId, Long actorUserId) {
        WorkspaceMember actorMember = accessService.requireMembership(workspaceId, actorUserId, WorkspaceRole.ADMIN);

        WorkspaceMember target = memberRepository.findByIdAndWorkspaceId(memberId, workspaceId)
                .orElseThrow(() -> new ResourceNotFoundException("Workspace member not found"));

        if (target.getRole() == WorkspaceRole.OWNER) {
            throw new BadRequestException("Workspace owner cannot be removed");
        }

        String removedEmail = target.getUser().getEmail();
        memberRepository.delete(target);

        auditService.record(
                actorMember.getWorkspace(),
                actorMember.getUser(),
                AuditAction.MEMBER_REMOVED,
                "WORKSPACE_MEMBER",
                memberId,
                "Removed " + removedEmail + " from workspace"
        );
    }
}
