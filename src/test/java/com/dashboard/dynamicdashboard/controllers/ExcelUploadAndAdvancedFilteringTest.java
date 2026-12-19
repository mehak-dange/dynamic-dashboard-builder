package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.dto.*;
import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.FilterOperator;
import com.dashboard.dynamicdashboard.enums.WidgetType;
import com.dashboard.dynamicdashboard.repositories.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ExcelUploadAndAdvancedFilteringTest {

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
    void retailSalesExcelUploadExactMathMultiFiltersCascadingAndExports() throws Exception {
        String token = registerAndLogin("Retail Analyst", "retail@insightforge.io", "Pass12345");
        long workspaceId = createWorkspace(token, "Retail Workspace");
        long datasetId = uploadExcelDataset(
                token, workspaceId, "Retail Sales", "demo-datasets/InsightForge_Retail_Sales.xlsx", 180);

        // 1. Verify SUM, AVG (ungrouped + grouped weighted average), MIN, MAX, COUNT, COUNT_DISTINCT
        JsonNode sumRev = previewMetric(token, new MetricRequest(
                "Total Revenue", null, datasetId, "Total Sales",
                AggregationType.SUM, null, List.of(), null, null, null));
        assertThat(sumRev.get("totalOrSummaryValue").asDouble()).isCloseTo(305441.00, within(0.01));

        JsonNode totalUnits = previewMetric(token, new MetricRequest(
                "Total Units", null, datasetId, "Quantity",
                AggregationType.SUM, null, List.of(), null, null, null));
        assertThat(totalUnits.get("totalOrSummaryValue").asDouble()).isCloseTo(794.0, within(0.01));

        JsonNode avgOrderUngrouped = previewMetric(token, new MetricRequest(
                "Avg Order Value", null, datasetId, "Total Sales",
                AggregationType.AVG, null, List.of(), null, null, null));
        assertThat(avgOrderUngrouped.get("totalOrSummaryValue").asDouble()).isCloseTo(1696.89, within(0.02));

        // Grouped AVG must return exact global weighted average (305441 / 180 = 1696.89), NOT mean of group averages
        JsonNode avgOrderByRegion = previewMetric(token, new MetricRequest(
                "Avg Order by Region", null, datasetId, "Total Sales",
                AggregationType.AVG, "Region", List.of(), null, null, null));
        assertThat(avgOrderByRegion.get("totalOrSummaryValue").asDouble()).isCloseTo(1696.89, within(0.02));
        assertThat(avgOrderByRegion.get("series").size()).isGreaterThanOrEqualTo(4);

        JsonNode distinctProducts = previewMetric(token, new MetricRequest(
                "Unique Products", null, datasetId, "Product",
                AggregationType.COUNT_DISTINCT, null, List.of(), null, null, null));
        assertThat(distinctProducts.get("totalOrSummaryValue").asDouble()).isGreaterThanOrEqualTo(5.0);

        JsonNode minSale = previewMetric(token, new MetricRequest(
                "Min Order", null, datasetId, "Total Sales",
                AggregationType.MIN, null, List.of(), null, null, null));
        JsonNode maxSale = previewMetric(token, new MetricRequest(
                "Max Order", null, datasetId, "Total Sales",
                AggregationType.MAX, null, List.of(), null, null, null));
        assertThat(minSale.get("totalOrSummaryValue").asDouble()).isPositive();
        assertThat(maxSale.get("totalOrSummaryValue").asDouble())
                .isGreaterThan(minSale.get("totalOrSummaryValue").asDouble());

        // 2. Create saved metrics + dashboard with DONUT + KPI + BAR widgets
        long revMetricId = createMetric(token, new MetricRequest(
                "Total Revenue", "Gross retail revenue", datasetId, "Total Sales",
                AggregationType.SUM, "Region", List.of(), null, null, null));
        long countMetricId = createMetric(token, new MetricRequest(
                "Order Count", "Count of orders", datasetId, "Order ID",
                AggregationType.COUNT, null, List.of(), null, null, null));

        MvcResult dashRes = mockMvc.perform(post("/api/dashboards/generate")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GenerateDashboardRequest(
                                "Retail Executive Board",
                                "Live retail metrics",
                                datasetId,
                                List.of(
                                        new SelectedMetricDto("Order Count", "Total Orders", "Order ID",
                                                AggregationType.COUNT, null, WidgetType.KPI),
                                        new SelectedMetricDto("Revenue by Category", "Category share", "Total Sales",
                                                AggregationType.SUM, "Category", WidgetType.DONUT),
                                        new SelectedMetricDto("Revenue by Region", "Regional bars", "Total Sales",
                                                AggregationType.SUM, "Region", WidgetType.BAR)
                                )
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.widgetsCreated").value(3))
                .andReturn();
        long dashboardId = objectMapper.readTree(dashRes.getResponse().getContentAsString())
                .get("dashboardId").asLong();

        // 3. Test combined Region=South + Category=Electronics (exact ground truth: 22 orders, 40105.00 revenue)
        MetricExecutionRequest southElectronicsReq = new MetricExecutionRequest(
                true,
                List.of(
                        new MetricFilterDto("Region", FilterOperator.EQ, "South"),
                        new MetricFilterDto("Category", FilterOperator.EQ, "Electronics")
                ),
                null, null, null);

        mockMvc.perform(post("/api/metrics/" + revMetricId + "/execute")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(southElectronicsReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrSummaryValue").value(40105.0));

        mockMvc.perform(post("/api/metrics/" + countMetricId + "/execute")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(southElectronicsReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrSummaryValue").value(22.0));

        // 4. Test multi-select IN filter + Date Range + Numeric filter
        MetricExecutionRequest inReq = new MetricExecutionRequest(
                true,
                List.of(new MetricFilterDto("Region", FilterOperator.IN, null, List.of("South", "North"))),
                "Order Date",
                LocalDate.of(2026, 7, 1),
                LocalDate.of(2026, 12, 31));
        MvcResult inRes = mockMvc.perform(post("/api/metrics/" + revMetricId + "/execute")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(inReq)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode inJson = objectMapper.readTree(inRes.getResponse().getContentAsString());
        assertThat(inJson.get("series").size()).isEqualTo(2);
        assertThat(inJson.get("totalOrSummaryValue").asDouble()).isGreaterThan(40105.0);

        // 5. Zero-record filter combination handles gracefully
        MetricExecutionRequest zeroReq = new MetricExecutionRequest(
                true,
                List.of(new MetricFilterDto("Region", FilterOperator.EQ, "Antarctica")),
                null, null, null);
        mockMvc.perform(post("/api/metrics/" + countMetricId + "/execute")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(zeroReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrSummaryValue").value(0.0));

        // 6. Test cascading filter options endpoint
        mockMvc.perform(post("/api/dashboards/" + dashboardId + "/filters")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new MetricExecutionRequest(
                                false,
                                List.of(new MetricFilterDto("Region", FilterOperator.EQ, "South")),
                                null, null, null))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dashboardId").value(dashboardId))
                .andExpect(jsonPath("$.filterFields[0].distinctValues").isArray());

        // 7. Test filtered CSV & Apache POI Excel exports
        MvcResult csvExport = mockMvc.perform(post("/api/dashboards/" + dashboardId + "/export/csv")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(southElectronicsReq)))
                .andExpect(status().isOk())
                .andReturn();
        String csvBody = csvExport.getResponse().getContentAsString();
        assertThat(csvBody).contains("Region EQ South");
        assertThat(csvBody).contains("22");

        MvcResult xlsxExport = mockMvc.perform(post("/api/dashboards/" + dashboardId + "/export/excel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(southElectronicsReq)))
                .andExpect(status().isOk())
                .andReturn();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsxExport.getResponse().getContentAsByteArray()))) {
            assertThat(wb.getNumberOfSheets()).isGreaterThanOrEqualTo(2);
            assertThat(wb.getSheetAt(0).getSheetName()).isEqualTo("Summary");
        }

        // 8. Test dashboard duplication & unauthorized workspace isolation
        mockMvc.perform(post("/api/dashboards/" + dashboardId + "/duplicate")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Retail Executive Board (Copy)"))
                .andExpect(jsonPath("$.widgetCount").value(3));

        String otherToken = registerAndLogin("Intruder", "intruder@insightforge.io", "Pass12345");
        mockMvc.perform(get("/api/dashboards/" + dashboardId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + otherToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void employeeAndEcommerceExcelUploadsMatchGroundTruthAggregations() throws Exception {
        String token = registerAndLogin("Data Lead", "lead@insightforge.io", "Pass12345");
        long workspaceId = createWorkspace(token, "Ops Workspace");

        long empDatasetId = uploadExcelDataset(
                token, workspaceId, "Employee Performance",
                "demo-datasets/InsightForge_Employee_Performance.xlsx", 150);

        assertThat(previewMetric(token, new MetricRequest(
                "Avg Score", null, empDatasetId, "Performance Score",
                AggregationType.AVG, null, List.of(), null, null, null))
                .get("totalOrSummaryValue").asDouble()).isCloseTo(80.84, within(0.02));

        assertThat(previewMetric(token, new MetricRequest(
                "Avg Salary", null, empDatasetId, "Salary",
                AggregationType.AVG, null, List.of(), null, null, null))
                .get("totalOrSummaryValue").asDouble()).isCloseTo(97626.67, within(0.5));

        assertThat(previewMetric(token, new MetricRequest(
                "Projects Completed", null, empDatasetId, "Projects Completed",
                AggregationType.SUM, null, List.of(), null, null, null))
                .get("totalOrSummaryValue").asDouble()).isCloseTo(1147.0, within(0.01));

        assertThat(previewMetric(token, new MetricRequest(
                "Tasks Completed", null, empDatasetId, "Tasks Completed",
                AggregationType.SUM, null, List.of(), null, null, null))
                .get("totalOrSummaryValue").asDouble()).isCloseTo(10426.0, within(0.01));

        long ecomDatasetId = uploadExcelDataset(
                token, workspaceId, "Ecommerce Orders",
                "demo-datasets/InsightForge_Ecommerce_Orders.xlsx", 200);

        assertThat(previewMetric(token, new MetricRequest(
                "Ecom Revenue", null, ecomDatasetId, "Revenue",
                AggregationType.SUM, null, List.of(), null, null, null))
                .get("totalOrSummaryValue").asDouble()).isCloseTo(105335.00, within(0.01));

        assertThat(previewMetric(token, new MetricRequest(
                "Total Discounts", null, ecomDatasetId, "Discount",
                AggregationType.SUM, null, List.of(), null, null, null))
                .get("totalOrSummaryValue").asDouble()).isCloseTo(2550.00, within(0.01));

        assertThat(previewMetric(token, new MetricRequest(
                "Avg Ecom Order", null, ecomDatasetId, "Revenue",
                AggregationType.AVG, null, List.of(), null, null, null))
                .get("totalOrSummaryValue").asDouble()).isCloseTo(526.68, within(0.05));

        assertThat(previewMetric(token, new MetricRequest(
                "Completed Orders", null, ecomDatasetId, "Order ID",
                AggregationType.COUNT, null,
                List.of(new MetricFilterDto("Order Status", FilterOperator.EQ, "Completed")),
                null, null, null)).get("totalOrSummaryValue").asDouble()).isCloseTo(103.0, within(0.01));

        assertThat(previewMetric(token, new MetricRequest(
                "Cancelled Orders", null, ecomDatasetId, "Order ID",
                AggregationType.COUNT, null,
                List.of(new MetricFilterDto("Order Status", FilterOperator.EQ, "Cancelled")),
                null, null, null)).get("totalOrSummaryValue").asDouble()).isCloseTo(31.0, within(0.01));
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

    private long uploadExcelDataset(
            String token, long workspaceId, String name, String relativePath, int expectedRows) throws Exception {
        Path filePath = Paths.get(relativePath);
        assertThat(Files.exists(filePath)).isTrue();
        byte[] bytes = Files.readAllBytes(filePath);
        MockMultipartFile file = new MockMultipartFile(
                "file",
                filePath.getFileName().toString(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                bytes);
        MvcResult res = mockMvc.perform(multipart("/api/datasets/upload")
                        .file(file)
                        .param("workspaceId", String.valueOf(workspaceId))
                        .param("name", name)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.rowCount").value(expectedRows))
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private JsonNode previewMetric(String token, MetricRequest req) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/metrics/preview")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    private long createMetric(String token, MetricRequest req) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/metrics")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }
}
