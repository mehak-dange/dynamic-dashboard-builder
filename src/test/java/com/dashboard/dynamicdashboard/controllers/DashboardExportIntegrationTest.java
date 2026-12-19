package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.*;
import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import com.dashboard.dynamicdashboard.repositories.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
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

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class DashboardExportIntegrationTest {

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
    void dashboardWidgetsPersistAndExportGenuineCsvAndExcelWorkbooks() throws Exception {
        String token = registerAndLogin("Builder", "builder@insightforge.io", "Pass12345");
        long workspaceId = createWorkspace(token, "Executive BI");
        long datasetId = uploadDataset(token, workspaceId);

        // Create metric
        MetricRequest metricReq = new MetricRequest(
                "Regional Revenue", "Revenue by region", datasetId,
                "revenue", AggregationType.SUM, "region", null, null, null, null
        );
        MvcResult metricRes = mockMvc.perform(post("/api/metrics")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(metricReq)))
                .andExpect(status().isCreated())
                .andReturn();
        long metricId = objectMapper.readTree(metricRes.getResponse().getContentAsString()).get("id").asLong();

        // Create dashboard
        MvcResult dashRes = mockMvc.perform(post("/api/dashboards")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new DashboardRequest(workspaceId, "Q1 Executive Board", "Board summary", null))))
                .andExpect(status().isCreated())
                .andReturn();
        long dashboardId = objectMapper.readTree(dashRes.getResponse().getContentAsString()).get("id").asLong();

        // Add widget
        MvcResult widgetRes = mockMvc.perform(post("/api/dashboards/" + dashboardId + "/widgets")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new WidgetRequest("Revenue by Region", WidgetType.BAR, metricId, null, 0, 0, 8, 2))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.width").value(8))
                .andReturn();
        long widgetId = objectMapper.readTree(widgetRes.getResponse().getContentAsString()).get("id").asLong();

        // Refresh widget
        mockMvc.perform(post("/api/widgets/" + widgetId + "/refresh")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fromCache").value(false))
                .andExpect(jsonPath("$.totalOrSummaryValue").value(500.0));

        // Reload dashboard and confirm persisted widget
        mockMvc.perform(get("/api/dashboards/" + dashboardId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.widgetCount").value(1))
                .andExpect(jsonPath("$.widgets[0].title").value("Revenue by Region"))
                .andExpect(jsonPath("$.widgets[0].lastRefreshedAt").isNotEmpty());

        // Export CSV
        MvcResult csvRes = mockMvc.perform(get("/api/dashboards/" + dashboardId + "/export/csv")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        org.hamcrest.Matchers.containsString("q1-executive-board-export.csv")))
                .andReturn();
        String csvBody = csvRes.getResponse().getContentAsString();
        assertThat(csvBody).contains("Q1 Executive Board", "Revenue by Region", "North,300", "South,200");

        // Export Excel (.xlsx) and verify with Apache POI
        MvcResult xlsxRes = mockMvc.perform(get("/api/dashboards/" + dashboardId + "/export/excel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        org.hamcrest.Matchers.containsString("q1-executive-board-export.xlsx")))
                .andReturn();

        byte[] xlsxBytes = xlsxRes.getResponse().getContentAsByteArray();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsxBytes))) {
            assertThat(wb.getNumberOfSheets()).isEqualTo(2);
            Sheet summary = wb.getSheet("Summary");
            assertThat(summary).isNotNull();
            assertThat(summary.getRow(0).getCell(1).getStringCellValue()).isEqualTo("Q1 Executive Board");

            Sheet widgetSheet = wb.getSheet("Revenue by Region");
            assertThat(widgetSheet).isNotNull();
            assertThat(widgetSheet.getRow(10).getCell(0).getStringCellValue()).isEqualTo("North");
            assertThat(widgetSheet.getRow(10).getCell(1).getNumericCellValue()).isEqualTo(300.0);
        }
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

    private long uploadDataset(String token, long workspaceId) throws Exception {
        String csv = "region,revenue\nNorth,300\nSouth,200\n";
        MockMultipartFile file = new MockMultipartFile(
                "file", "rev.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));
        MvcResult res = mockMvc.perform(multipart("/api/datasets/upload")
                        .file(file)
                        .param("workspaceId", String.valueOf(workspaceId))
                        .param("name", "Regional Sales")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }
}
