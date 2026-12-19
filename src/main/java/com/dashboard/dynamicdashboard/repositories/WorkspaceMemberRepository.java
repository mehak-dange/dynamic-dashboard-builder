package com.dashboard.dynamicdashboard.repositories;

import com.dashboard.dynamicdashboard.entities.WorkspaceMember;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface WorkspaceMemberRepository extends JpaRepository<WorkspaceMember, Long> {

    @Query("""
            SELECT wm FROM WorkspaceMember wm
            JOIN FETCH wm.workspace w
            JOIN FETCH w.owner
            WHERE wm.user.id = :userId
            ORDER BY w.updatedAt DESC
            """)
    List<WorkspaceMember> findAllByUserIdWithWorkspace(@Param("userId") Long userId);

    @Query("""
            SELECT wm FROM WorkspaceMember wm
            JOIN FETCH wm.user u
            WHERE wm.workspace.id = :workspaceId
            ORDER BY wm.joinedAt ASC
            """)
    List<WorkspaceMember> findAllByWorkspaceIdWithUser(@Param("workspaceId") Long workspaceId);

    @Query("""
            SELECT wm FROM WorkspaceMember wm
            JOIN FETCH wm.workspace w
            JOIN FETCH wm.user u
            WHERE wm.workspace.id = :workspaceId AND wm.user.id = :userId
            """)
    Optional<WorkspaceMember> findByWorkspaceIdAndUserId(
            @Param("workspaceId") Long workspaceId,
            @Param("userId") Long userId
    );

    @Query("""
            SELECT wm FROM WorkspaceMember wm
            JOIN FETCH wm.user u
            WHERE wm.id = :memberId AND wm.workspace.id = :workspaceId
            """)
    Optional<WorkspaceMember> findByIdAndWorkspaceId(
            @Param("memberId") Long memberId,
            @Param("workspaceId") Long workspaceId
    );

    boolean existsByWorkspaceIdAndUserId(Long workspaceId, Long userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM WorkspaceMember wm WHERE wm.workspace.id = :workspaceId")
    void deleteByWorkspaceId(@Param("workspaceId") Long workspaceId);
}
