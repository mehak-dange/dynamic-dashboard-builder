package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.*;
import com.dashboard.dynamicdashboard.enums.FilterOperator;
import com.dashboard.dynamicdashboard.enums.WidgetType;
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
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class SmartDashboardAndFilterIntegrationTest {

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
    void analyzeGenerateEditDeleteAndApplyRealFiltersAcrossStudentDataset() throws Exception {
        String token = registerAndLogin("Mentor", "mentor@insightforge.io", "Pass12345");
        long workspaceId = createWorkspace(token, "Academic Analytics");
        long datasetId = uploadStudentCsv(token, workspaceId);

        // 1. Analyze dataset -> must produce diverse visualization types (not just BAR)
        MvcResult analyzeRes = mockMvc.perform(get("/api/datasets/" + datasetId + "/analyze")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rowCount").value(6))
                .andReturn();

        JsonNode analysis = objectMapper.readTree(analyzeRes.getResponse().getContentAsString());
        JsonNode suggestions = analysis.get("suggestedMetrics");
        assertThat(suggestions.size()).isGreaterThanOrEqualTo(5);

        Set<String> suggestedVizTypes = new HashSet<>();
        List<SelectedMetricDto> selected = new ArrayList<>();
        for (JsonNode s : suggestions) {
            suggestedVizTypes.add(s.get("suggestedVisualization").asText());
            if (selected.size() < 6) {
                selected.add(new SelectedMetricDto(
                        s.get("suggestedName").asText(),
                        s.get("description").asText(),
                        s.get("metricField").asText(),
                        com.dashboard.dynamicdashboard.enums.AggregationType.valueOf(s.get("aggregationType").asText()),
                        s.get("groupByField").isNull() ? null : s.get("groupByField").asText(),
                        WidgetType.valueOf(s.get("suggestedVisualization").asText())
                ));
            }
        }
        assertThat(suggestedVizTypes).contains("KPI", "DONUT");
        assertThat(suggestedVizTypes.size()).isGreaterThanOrEqualTo(3);

        // 2. Generate dashboard from suggestions
        MvcResult genRes = mockMvc.perform(post("/api/dashboards/generate")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new GenerateDashboardRequest("Student Board", "Auto-generated", datasetId, selected))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.widgetsCreated").value(6))
                .andReturn();

        JsonNode genJson = objectMapper.readTree(genRes.getResponse().getContentAsString());
        long dashboardId = genJson.get("dashboardId").asLong();
        long firstWidgetId = genJson.get("widgets").get(0).get("widgetId").asLong();
        long firstMetricId = genJson.get("widgets").get(0).get("metricId").asLong();

        // 3. Retrieve dashboard filter metadata -> real distinct categories & date bounds
        mockMvc.perform(get("/api/dashboards/" + dashboardId + "/filters")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dashboardId").value(dashboardId))
                .andExpect(jsonPath("$.filterFields[?(@.normalizedName=='department')].distinctValues").isNotEmpty());

        // 4. Execute metric with real runtime dashboard filter -> must affect calculated value
        MetricExecutionRequest csFilter = new MetricExecutionRequest(
                false,
                List.of(new MetricFilterDto("department", FilterOperator.EQ, "CS")),
                "enrollment_date",
                LocalDate.of(2026, 1, 1),
                LocalDate.of(2026, 12, 31)
        );
        mockMvc.perform(post("/api/metrics/" + firstMetricId + "/execute")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(csFilter)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrSummaryValue").value(3))
                .andExpect(jsonPath("$.explanation.appliedFilters[0]").value("department EQ 'CS'"));

        // Invalid filter field rejected
        MetricExecutionRequest badFilter = new MetricExecutionRequest(
                false,
                List.of(new MetricFilterDto("non_existent_col; DROP TABLE", FilterOperator.EQ, "CS")),
                null, null, null
        );
        mockMvc.perform(post("/api/metrics/" + firstMetricId + "/execute")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badFilter)))
                .andExpect(status().isBadRequest());

        // 5. Edit widget visualization & title, save layout, and verify persistence
        mockMvc.perform(put("/api/widgets/" + firstWidgetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new WidgetRequest("Headcount KPI", WidgetType.DONUT, firstMetricId, null, 0, 0, 4, 2))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Headcount KPI"))
                .andExpect(jsonPath("$.widgetType").value("DONUT"))
                .andExpect(jsonPath("$.width").value(4));

        mockMvc.perform(put("/api/dashboards/" + dashboardId + "/layout")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                List.of(new WidgetLayoutUpdateDto(firstWidgetId, 0, 0, 6, 2)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.widgets[0].width").value(6));

        // 6. Delete widget -> removes widget from dashboard, preserves saved metric!
        mockMvc.perform(delete("/api/widgets/" + firstWidgetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/metrics/" + firstMetricId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(firstMetricId));
    }

    private String registerAndLogin(String name, String email, String password) throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterRequest(name, email, password))))
                .andExpect(status().isCreated());
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(email, password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private long createWorkspace(String token, String name) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/workspaces")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new WorkspaceRequest(name, null))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long uploadStudentCsv(String token, long workspaceId) throws Exception {
        String csv = "student_id,department,learning_mode,enrollment_date,attendance,exam_score\n"
                + "101,CS,Online,2026-01-15,92,88\n"
                + "102,CS,Hybrid,2026-02-10,85,81\n"
                + "103,CS,In-Person,2026-03-05,95,94\n"
                + "104,ECE,Online,2026-01-20,78,74\n"
                + "105,ECE,Hybrid,2026-02-18,88,82\n"
                + "106,ME,In-Person,2026-03-12,72,68\n";
        MockMultipartFile file = new MockMultipartFile(
                "file", "students.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));
        MvcResult res = mockMvc.perform(multipart("/api/datasets/upload")
                        .file(file)
                        .param("workspaceId", String.valueOf(workspaceId))
                        .param("name", "Student Performance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }
}
