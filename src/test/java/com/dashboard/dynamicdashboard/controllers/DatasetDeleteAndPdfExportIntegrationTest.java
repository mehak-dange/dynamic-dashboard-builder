package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.*;
import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.FilterOperator;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import com.dashboard.dynamicdashboard.repositories.*;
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
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class DatasetDeleteAndPdfExportIntegrationTest {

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
    void deleteDatasetWithDependentMetricsAndWidgetsSucceedsWithoutAffectingOtherDatasets() throws Exception {
        String token = registerAndLogin("Owner", "owner.del@insightforge.io", "Pass12345");
        String intruder = registerAndLogin("Intruder", "intruder.del@insightforge.io", "Pass12345");
        long workspaceId = createWorkspace(token, "Cleanup Workspace");

        long ds1 = uploadCsv(token, workspaceId, "Sales One",
                "order_id,region,amount\n1,North,100\n2,South,200\n");
        long ds2 = uploadCsv(token, workspaceId, "Sales Two",
                "order_id,region,amount\n3,East,350\n4,West,450\n");

        // Create dashboard & widgets depending on ds1
        mockMvc.perform(post("/api/dashboards/generate")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GenerateDashboardRequest(
                                "DS1 Board", "To test cascade cleanup", ds1,
                                List.of(
                                        new SelectedMetricDto("Total Amount", "Sum", "amount", AggregationType.SUM, null, WidgetType.KPI),
                                        new SelectedMetricDto("Amount by Region", "By region", "amount", AggregationType.SUM, "region", WidgetType.BAR)
                                )
                        ))))
                .andExpect(status().isCreated());

        // Unauthorized user cannot delete ds1
        mockMvc.perform(delete("/api/datasets/" + ds1)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + intruder))
                .andExpect(status().isForbidden());

        // Authorized delete succeeds cleanly (204, NOT 500 StaleStateException!)
        mockMvc.perform(delete("/api/datasets/" + ds1)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isNoContent());

        // ds1 is gone, ds2 remains intact
        mockMvc.perform(get("/api/datasets/" + ds1)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/datasets/" + ds2)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Sales Two"));
    }

    @Test
    void exportDashboardPdfGeneratesValidMultiPagePdfWithActiveFiltersAndEmptyDashboard() throws Exception {
        String token = registerAndLogin("Analyst", "pdf.analyst@insightforge.io", "Pass12345");
        long workspaceId = createWorkspace(token, "PDF Workspace");

        byte[] xlsx = Files.readAllBytes(Paths.get("demo-datasets/InsightForge_Retail_Sales.xlsx"));
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "InsightForge_Retail_Sales.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                xlsx);
        MvcResult upRes = mockMvc.perform(multipart("/api/datasets/upload")
                        .file(file)
                        .param("workspaceId", String.valueOf(workspaceId))
                        .param("name", "Retail Sales")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn();
        long datasetId = objectMapper.readTree(upRes.getResponse().getContentAsString()).get("id").asLong();

        // Generate dashboard covering KPI, BAR, DONUT, LINE, HORIZONTAL_BAR, and TABLE
        MvcResult genRes = mockMvc.perform(post("/api/dashboards/generate")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GenerateDashboardRequest(
                                "Retail Executive PDF Board",
                                "Full multi-page PDF export test",
                                datasetId,
                                List.of(
                                        new SelectedMetricDto("Total Revenue", "Total Sales", "Total Sales", AggregationType.SUM, null, WidgetType.KPI),
                                        new SelectedMetricDto("Total Orders", "Order Count", "Order ID", AggregationType.COUNT, null, WidgetType.KPI),
                                        new SelectedMetricDto("Revenue by Region", "By Region", "Total Sales", AggregationType.SUM, "Region", WidgetType.DONUT),
                                        new SelectedMetricDto("Revenue by Category", "By Category", "Total Sales", AggregationType.SUM, "Category", WidgetType.BAR),
                                        new SelectedMetricDto("Sales Trend", "Daily Trend", "Total Sales", AggregationType.SUM, "Order Date", WidgetType.LINE),
                                        new SelectedMetricDto("Top Products", "Products", "Total Sales", AggregationType.SUM, "Product", WidgetType.HORIZONTAL_BAR),
                                        new SelectedMetricDto("Detail Table", "Table", "Total Sales", AggregationType.SUM, "Region", WidgetType.TABLE)
                                )
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long dashboardId = objectMapper.readTree(genRes.getResponse().getContentAsString()).get("dashboardId").asLong();

        MetricExecutionRequest filterReq = new MetricExecutionRequest(
                false,
                List.of(new MetricFilterDto("Region", FilterOperator.EQ, "South")),
                null, null, null);

        MvcResult pdfRes = mockMvc.perform(post("/api/dashboards/" + dashboardId + "/export/pdf")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(filterReq)))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PDF))
                .andReturn();

        byte[] pdfBytes = pdfRes.getResponse().getContentAsByteArray();
        String header = new String(pdfBytes, 0, Math.min(5, pdfBytes.length), StandardCharsets.US_ASCII);
        assertThat(header).isEqualTo("%PDF-");
        assertThat(pdfBytes.length).isGreaterThan(3000);
        assertThat(pdfRes.getResponse().getHeader(HttpHeaders.CONTENT_DISPOSITION))
                .contains("attachment")
                .contains(".pdf");

        // Also test empty dashboard PDF export gracefully
        MvcResult emptyDashRes = mockMvc.perform(post("/api/dashboards")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"workspaceId\":" + workspaceId + ",\"name\":\"Empty Board\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        long emptyDashId = objectMapper.readTree(emptyDashRes.getResponse().getContentAsString()).get("id").asLong();

        MvcResult emptyPdf = mockMvc.perform(get("/api/dashboards/" + emptyDashId + "/export/pdf")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PDF))
                .andReturn();
        assertThat(new String(emptyPdf.getResponse().getContentAsByteArray(), 0, 5, StandardCharsets.US_ASCII))
                .isEqualTo("%PDF-");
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

    private long uploadCsv(String token, long workspaceId, String name, String csv) throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file", "data.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));
        MvcResult res = mockMvc.perform(multipart("/api/datasets/upload")
                        .file(file)
                        .param("workspaceId", String.valueOf(workspaceId))
                        .param("name", name)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }
}
