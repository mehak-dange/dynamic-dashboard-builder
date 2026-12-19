package com.dashboard.dynamicdashboard.controllers;

import com.dashboard.dynamicdashboard.config.CacheConfig;
import com.dashboard.dynamicdashboard.dto.*;
import com.dashboard.dynamicdashboard.enums.AggregationType;
import com.dashboard.dynamicdashboard.enums.FilterOperator;
import com.dashboard.dynamicdashboard.repositories.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.benmanes.caffeine.cache.Cache;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cache.CacheManager;
import org.springframework.cache.caffeine.CaffeineCache;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class MetricAndCacheIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private CacheManager cacheManager;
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
    void cleanDbAndCache() {
        var cache = cacheManager.getCache(CacheConfig.METRIC_RESULTS_CACHE);
        if (cache != null) {
            cache.clear();
        }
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
    void dynamicCriteriaAggregationsValidationAndCaffeineCachingWorkEndToEnd() throws Exception {
        String token = registerAndLogin("Analyst", "analyst@insightforge.io", "Pass12345");
        long workspaceId = createWorkspace(token, "Revenue Ops");
        long datasetId = uploadSalesCsv(token, workspaceId);

        // 1. Preview dataset
        mockMvc.perform(get("/api/datasets/" + datasetId + "/preview")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRows").value(4))
                .andExpect(jsonPath("$.columns.length()").value(4));

        // 2. Preview SUM(revenue) grouped by region with filter category EQ Electronics
        MetricRequest sumReq = new MetricRequest(
                "Electronics Revenue by Region",
                "Revenue grouped by region",
                datasetId,
                "revenue",
                AggregationType.SUM,
                "region",
                List.of(new MetricFilterDto("category", FilterOperator.EQ, "Electronics")),
                "order_date",
                LocalDate.of(2026, 1, 1),
                LocalDate.of(2026, 1, 31)
        );

        mockMvc.perform(post("/api/metrics/preview")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sumReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrSummaryValue").value(350.0))
                .andExpect(jsonPath("$.series[0].label").value("North"))
                .andExpect(jsonPath("$.series[0].value").value(250.0))
                .andExpect(jsonPath("$.series[1].label").value("South"))
                .andExpect(jsonPath("$.series[1].value").value(100.0))
                .andExpect(jsonPath("$.explanation.safeQuerySummary").value(
                        "Calculate SUM(revenue) across dataset 'Q1 Sales' grouped by region where category EQ 'Electronics' within order_date from 2026-01-01 to 2026-01-31"
                ));

        // 3. Reject SQL-injection-like unknown column and invalid aggregation on categorical column
        MetricRequest sqlInjectionAttempt = new MetricRequest(
                "Bad Metric", null, datasetId, "revenue; DROP TABLE users", AggregationType.SUM, null, null, null, null, null
        );
        mockMvc.perform(post("/api/metrics/preview")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sqlInjectionAttempt)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Invalid Metric Configuration"));

        MetricRequest sumOnCategory = new MetricRequest(
                "Invalid Sum", null, datasetId, "region", AggregationType.SUM, null, null, null, null, null
        );
        mockMvc.perform(post("/api/metrics/preview")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sumOnCategory)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("requires a NUMERIC column")));

        // 4. Save metric and verify Caffeine cache hit + invalidation on update
        MetricRequest countReq = new MetricRequest(
                "Total Orders", "All order rows", datasetId, "region", AggregationType.COUNT, null, null, null, null, null
        );
        MvcResult savedMetricRes = mockMvc.perform(post("/api/metrics")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(countReq)))
                .andExpect(status().isCreated())
                .andReturn();
        long metricId = objectMapper.readTree(savedMetricRes.getResponse().getContentAsString()).get("id").asLong();

        // First execute -> cache miss
        mockMvc.perform(post("/api/metrics/" + metricId + "/execute")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrSummaryValue").value(4))
                .andExpect(jsonPath("$.fromCache").value(false));

        // Second execute -> cache hit
        mockMvc.perform(post("/api/metrics/" + metricId + "/execute")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrSummaryValue").value(4))
                .andExpect(jsonPath("$.fromCache").value(true));

        CaffeineCache springCache = (CaffeineCache) cacheManager.getCache(CacheConfig.METRIC_RESULTS_CACHE);
        assertThat(springCache).isNotNull();
        Cache<Object, Object> nativeCache = springCache.getNativeCache();
        assertThat(nativeCache.stats().hitCount()).isGreaterThanOrEqualTo(1L);

        // Update metric -> evicts cache -> next execute is a miss again
        MetricRequest updatedMetric = new MetricRequest(
                "North Orders", "Filtered", datasetId, "region", AggregationType.COUNT, null,
                List.of(new MetricFilterDto("region", FilterOperator.EQ, "North")),
                null, null, null
        );
        mockMvc.perform(put("/api/metrics/" + metricId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updatedMetric)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/metrics/" + metricId + "/execute")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrSummaryValue").value(2))
                .andExpect(jsonPath("$.fromCache").value(false));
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

    private long uploadSalesCsv(String token, long workspaceId) throws Exception {
        String csv = "order_date,region,category,revenue\n"
                + "2026-01-05,North,Electronics,150.00\n"
                + "2026-01-10,North,Electronics,100.00\n"
                + "2026-01-12,South,Electronics,100.00\n"
                + "2026-02-02,West,Apparel,200.00\n";
        MockMultipartFile file = new MockMultipartFile(
                "file", "sales.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));
        MvcResult res = mockMvc.perform(multipart("/api/datasets/upload")
                        .file(file)
                        .param("workspaceId", String.valueOf(workspaceId))
                        .param("name", "Q1 Sales")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        return json.get("id").asLong();
    }
}
