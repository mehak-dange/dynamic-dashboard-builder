# InsightForge — The Explainable Analytics Workspace

**InsightForge** is a full-stack Dynamic Data Dashboard Builder built with **Java 21**, **Spring Boot 3.5.16**, **PostgreSQL**, **React**, **TypeScript**, **Tailwind CSS**, and **Recharts**. Users can manage multi-tenant workspaces, upload arbitrary CSV and Excel (`.xlsx`) datasets, inspect inferred schemas, define reusable metrics, auto-generate diverse visualizations in a balanced BI workspace, customize dashboard layouts, apply interactive backend-enforced filters with chart cross-filtering, inspect *Explain My Numbers* breakdowns, and export live filtered reports to CSV or Excel.

---

## Problem Statement & Objectives

Business teams often rely on static spreadsheets or manually written SQL queries to explore operational data. InsightForge eliminates raw SQL authoring by:
- Automatically detecting dataset schemas (`NUMERIC`, `CATEGORICAL`, `DATE`, `BOOLEAN`, `TEXT`) from uploaded CSV and `.xlsx` files.
- Recommending appropriate visualizations (`KPI`, `BAR`, `HORIZONTAL_BAR`, `LINE`, `AREA`, `PIE`, `DONUT`, `TABLE`) based on aggregation semantics and cardinality.
- Executing type-safe dynamic `GROUP BY` aggregations (`SUM`, `COUNT`, `COUNT_DISTINCT`, `AVG`, `MIN`, `MAX`) using the **JPA Criteria API** with server-side column whitelisting.
- Providing an explainable, trustworthy BI interface (*Explain My Numbers*, data freshness, Caffeine caching, and workspace audit logs).

---

## Key Capabilities

- **Stateless JWT Authentication & RBAC:** BCrypt password hashing, normalized email uniqueness, `Role` (`USER`, `ADMIN`), and workspace-level access control (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`).
- **CSV & Excel (`.xlsx`) Ingestion & Schema Detection:** Validates file type/size (up to 10 MB), strips UTF-8 BOM, evaluates Excel formulas via Apache POI, normalizes currency/percentage strings, rejects malformed rows/duplicate headers, and stores typed values in normalized `DatasetRow` / `DatasetCell` tables.
- **Smart Visualization Recommendation (`ChartRecommendationService`):** Automatically matches metric semantics and category cardinality to `KPI`, `BAR`, `HORIZONTAL_BAR`, `LINE`, `AREA`, `PIE`, `DONUT`, or `TABLE` rather than defaulting everything to bar charts.
- **Global BI Dashboard Layout Engine (`dashboardLayoutEngine.ts`):** Organizes any dataset's generated or saved dashboard into a collapsible left filter rail, a horizontal executive KPI summary row (up to 6 cards), a 12-column row-balanced Primary Analytics grid, and a collapsible Detailed Insights section.
- **Dynamic JPA Criteria Engine (`MetricQueryExecutor` & `MetricService`):** Executes type-safe `CriteriaBuilder` / `CriteriaQuery` `SUM`, `COUNT`, `COUNT_DISTINCT`, `AVG`, `MIN`, and `MAX` aggregations with dynamic `GROUP BY`, validated filters (`EQ`, `NEQ`, `IN`, `GT`, `GTE`, `LT`, `LTE`, `CONTAINS`), and date ranges—zero raw SQL concatenation.
- **Interactive Dashboard Experience:**
  - Three-dot widget menu (`Edit Widget`, `Change Visualization`, `Refresh`, `View Metric Details`, `Remove Widget` with confirmation preserving the underlying saved metric).
  - `+ Add Insight` modal to attach existing saved metrics or create new metrics directly on a dashboard.
  - Collapsible left filter panel with searchable multi-select dropdowns, date presets (`Today`, `Yesterday`, `This Week`, `Last Week`, `This Month`, `Last Month`, `This Quarter`, `This Year`, `Custom`), numeric ranges, text search, cascading filter options, and chart click cross-filtering.
  - Drag-and-drop widget reordering, resizable widths/heights, dashboard duplication, and persisted layout coordinates.
- **Explain My Numbers & Safe Query Preview:** Human-readable calculation summary, source dataset, aggregation, grouping, active filters, data freshness timestamp, cache hit status, and query latency.
- **Caffeine Caching:** Caches repeated metric queries with tenant/filter/date-isolated composite keys and evicts on dataset or metric updates.
- **Genuine Filtered CSV & Excel Exports:** Streams UTF-8 CSV via Apache Commons CSV and multi-sheet formatted `.xlsx` workbooks via Apache POI, respecting active dashboard filters and cross-filters.
- **Standardized Errors & Swagger UI:** RFC 9457 `ProblemDetail` error payloads via `@RestControllerAdvice` and interactive OpenAPI docs at `/swagger-ui.html`.

---

## Architecture & Project Structure

```text
dynamic-dashboard-builder/
├── src/main/java/com/dashboard/dynamicdashboard/
│   ├── config/         # SecurityConfig, CacheConfig (Caffeine), OpenApiConfig, JwtProperties, CorsProperties
│   ├── controllers/    # Thin REST controllers (Auth, Workspace, Dataset, DatasetAnalysis, Metric, Dashboard, Widget, Export, AuditLog)
│   ├── services/       # Transactional business rules, CsvParserService, ChartRecommendationService, MetricQueryExecutor, ExportService
│   ├── repositories/   # Spring Data JPA repositories with JOIN FETCH / @EntityGraph optimization
│   ├── entities/       # User, Workspace, WorkspaceMember, Dataset, DatasetColumn, DatasetRow, DatasetCell, MetricDefinition, Dashboard, WidgetConfig, AuditLog
│   ├── dto/            # Java record request/response payloads
│   ├── mappers/        # Entity-to-DTO mappers (never exposing JPA entities or password hashes)
│   ├── enums/          # Role, WorkspaceRole, ColumnDataType, AggregationType, FilterOperator, WidgetType, AuditAction
│   ├── exceptions/     # Custom domain exceptions + GlobalExceptionHandler (ProblemDetail)
│   └── security/       # JwtService, JwtAuthenticationFilter, CustomUserDetailsService, 401/403 handlers
└── frontend/src/
    ├── components/     # AppShell, ProtectedRoute, WidgetChartRenderer (Recharts), WidgetCard, DashboardFilterBar, Modals
    ├── context/        # AuthContext, WorkspaceContext, ThemeContext (dark-first), ToastContext
    ├── features/       # Landing, Login, Register, Overview, Workspaces, Datasets, DatasetAnalysis, MetricStudio, Dashboards, DashboardBuilder, Audit, Settings
    ├── lib/            # Centralized Axios API client & ProblemDetail error mapper
    ├── services/       # Typed backend API wrappers
    ├── types/          # Shared TypeScript interfaces matching backend DTOs
    └── utils/          # Role guards, number/date formatters
```

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Backend** | Java 21 LTS, Spring Boot 3.5.16, Spring Web, Spring Security (JWT `jjwt 0.12.6`), Spring Data JPA, Hibernate, Bean Validation, Spring Cache + Caffeine, Apache Commons CSV, Apache POI `5.4.0`, Springdoc OpenAPI `2.8.5` |
| **Database** | PostgreSQL (`dynamic_dashboard` in runtime), H2 in PostgreSQL compatibility mode (isolated automated tests) |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Recharts, React Router, React Hook Form, Zod, Axios, Lucide Icons |
| **Testing** | JUnit 5, Mockito, MockMvc, Vitest, React Testing Library |

---

## Database & Environment Setup

1. **Create PostgreSQL database:**
   ```sql
   CREATE DATABASE dynamic_dashboard;
   ```

2. **Configure environment variables** (see `.env.example`; never commit real credentials):
   ```powershell
   $env:DB_URL = "jdbc:postgresql://localhost:5432/dynamic_dashboard"
   $env:DB_USERNAME = "postgres"
   $env:DB_PASSWORD = Read-Host "Enter PostgreSQL password" -MaskInput
   $env:JWT_SECRET = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
   ```

3. **Run Backend:**
   ```powershell
   ./mvnw.cmd spring-boot:run
   ```
   Swagger UI is available at `http://localhost:8080/swagger-ui.html`.

4. **Run Frontend:**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.

---

## Core API Endpoints

| Area | Endpoints |
|---|---|
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| **Workspaces & RBAC** | `POST /api/workspaces`, `GET /api/workspaces`, `GET /api/workspaces/{id}`, `GET /api/workspaces/{id}/overview`, `PUT /api/workspaces/{id}`, `DELETE /api/workspaces/{id}`, `GET/POST/PUT/DELETE /api/workspaces/{id}/members` |
| **Datasets & Analysis** | `POST /api/datasets/upload`, `GET /api/workspaces/{id}/datasets`, `GET /api/datasets/{id}`, `GET /api/datasets/{id}/preview`, `GET /api/datasets/{id}/analyze`, `GET /api/datasets/{id}/filter-options`, `DELETE /api/datasets/{id}` |
| **Metrics** | `POST /api/metrics`, `GET /api/workspaces/{id}/metrics`, `GET /api/datasets/{id}/metrics`, `GET/PUT/DELETE /api/metrics/{id}`, `POST /api/metrics/preview`, `POST /api/metrics/{id}/execute` |
| **Dashboards & Widgets** | `POST /api/dashboards`, `POST /api/dashboards/generate`, `POST /api/dashboards/{id}/duplicate`, `GET /api/workspaces/{id}/dashboards`, `GET/PUT/DELETE /api/dashboards/{id}`, `GET/POST /api/dashboards/{id}/filters`, `PUT /api/dashboards/{id}/layout`, `GET/POST /api/dashboards/{id}/widgets`, `PUT/DELETE /api/widgets/{id}`, `POST /api/widgets/{id}/refresh` |
| **Exports & Audit** | `GET/POST /api/dashboards/{id}/export/csv`, `GET/POST /api/dashboards/{id}/export/excel`, `GET /api/workspaces/{id}/audit-logs` |

---

## Running Automated Tests

Automated backend tests run against an isolated in-memory H2 database (PostgreSQL compatibility mode) and require no external database credentials:

```powershell
# Backend (JUnit 5 + Mockito + MockMvc)
mvn test

# Frontend (Vitest + React Testing Library + TypeScript production build)
cd frontend
npm test
npm run build
```

---

## Key Design Decisions, Limitations & Future Enhancements

- **Normalized `DatasetRow` / `DatasetCell` Schema:** Storing typed cell values (`textValue`, `numericValue`, `dateValue`, `booleanValue`) lets arbitrary CSV and Excel schemas work with 100% standard JPA `CriteriaBuilder` `JOIN` and `GROUP BY` queries across both PostgreSQL and H2 without dynamic table DDL or SQL string concatenation.
- **Stateless JWT Logout:** Access tokens are stored in browser `sessionStorage` and cleared on sign-out or `401`. Because authentication is stateless, a valid unexpired token remains accepted until expiration unless a server-side token blocklist or token version check is added.
- **Single-Instance Caffeine Cache:** Caffeine provides low-latency in-memory caching for a single JVM instance; horizontal multi-instance deployments would swap `CaffeineCacheManager` for Redis.
- **Future Enhancements:** Scheduled dataset refreshes, Redis distributed cache support, PDF/PNG snapshot export, and server-side JWT refresh/revocation lists.
