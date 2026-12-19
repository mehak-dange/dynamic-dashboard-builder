package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.*;
import com.dashboard.dynamicdashboard.enums.WorkspaceRole;
import com.dashboard.dynamicdashboard.repositories.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class WorkspaceAndRbacIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private WidgetConfigRepository widgetRepository;
    @Autowired private DashboardRepository dashboardRepository;
    @Autowired private MetricDefinitionRepository metricRepository;
    @Autowired private DatasetCellRepository cellRepository;
    @Autowired private DatasetRowRepository rowRepository;
    @Autowired private DatasetColumnRepository columnRepository;
    @Autowired private DatasetRepository datasetRepository;
    @Autowired private AuditLogRepository auditLogRepository;
    @Autowired private WorkspaceMemberRepository memberRepository;
    @Autowired private WorkspaceRepository workspaceRepository;
    @Autowired private UserRepository userRepository;

    @BeforeEach
    void cleanDb() {
        widgetRepository.deleteAll();
        dashboardRepository.deleteAll();
        metricRepository.deleteAll();
        cellRepository.deleteAll();
        rowRepository.deleteAll();
        columnRepository.deleteAll();
        datasetRepository.deleteAll();
        auditLogRepository.deleteAll();
        memberRepository.deleteAll();
        workspaceRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void enforcesWorkspaceIsolationAndRoleHierarchy() throws Exception {
        String ownerToken = registerAndLogin("Owner User", "owner@insightforge.io", "Pass12345");
        String viewerToken = registerAndLogin("Viewer User", "viewer@insightforge.io", "Pass12345");
        String outsiderToken = registerAndLogin("Outsider User", "outsider@insightforge.io", "Pass12345");

        // Owner creates workspace
        MvcResult wsRes = mockMvc.perform(post("/api/workspaces")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new WorkspaceRequest("Finance HQ", "Private analytics"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.currentUserRole").value("OWNER"))
                .andReturn();

        long workspaceId = objectMapper.readTree(wsRes.getResponse().getContentAsString()).get("id").asLong();

        // Outsider cannot view workspace
        mockMvc.perform(get("/api/workspaces/" + workspaceId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + outsiderToken))
                .andExpect(status().isForbidden());

        // Owner invites Viewer
        MvcResult memberRes = mockMvc.perform(post("/api/workspaces/" + workspaceId + "/members")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AddMemberRequest("viewer@insightforge.io", WorkspaceRole.VIEWER))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("VIEWER"))
                .andReturn();

        long memberId = objectMapper.readTree(memberRes.getResponse().getContentAsString()).get("id").asLong();

        // Viewer can view workspace & audit logs
        mockMvc.perform(get("/api/workspaces/" + workspaceId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + viewerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentUserRole").value("VIEWER"));

        mockMvc.perform(get("/api/workspaces/" + workspaceId + "/audit-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + viewerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));

        // Viewer cannot upload CSV or create dashboard
        MockMultipartFile csvFile = new MockMultipartFile(
                "file", "data.csv", "text/csv", "region,amount\nNorth,100\n".getBytes(StandardCharsets.UTF_8));
        mockMvc.perform(multipart("/api/datasets/upload")
                        .file(csvFile)
                        .param("workspaceId", String.valueOf(workspaceId))
                        .param("name", "Sales")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + viewerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/dashboards")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + viewerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new DashboardRequest(workspaceId, "Test", null, null))))
                .andExpect(status().isForbidden());

        // Promote Viewer -> EDITOR, now can create dashboard, still cannot manage members or delete workspace
        mockMvc.perform(put("/api/workspaces/" + workspaceId + "/members/" + memberId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateMemberRoleRequest(WorkspaceRole.EDITOR))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("EDITOR"));

        mockMvc.perform(post("/api/dashboards")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + viewerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new DashboardRequest(workspaceId, "Editor Board", null, null))))
                .andExpect(status().isCreated());

        mockMvc.perform(delete("/api/workspaces/" + workspaceId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + viewerToken))
                .andExpect(status().isForbidden());

        // Owner deletes workspace cleanly
        mockMvc.perform(delete("/api/workspaces/" + workspaceId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + ownerToken))
                .andExpect(status().isNoContent());
    }

    private String registerAndLogin(String fullName, String email, String password) throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterRequest(fullName, email, password))))
                .andExpect(status().isCreated());

        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(email, password))))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode json = objectMapper.readTree(loginRes.getResponse().getContentAsString());
        return json.get("accessToken").asText();
    }
}
