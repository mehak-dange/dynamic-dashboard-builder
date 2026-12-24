# InsightForge — The Explainable Analytics Workspace

**InsightForge** is an enterprise-inspired **Dynamic Data Dashboard Builder** built for the **Axlero Learning Java Full Stack Development Internship**. It enables business users and analysts to upload arbitrary CSV and Excel (`.xlsx`) datasets, automatically infer schemas and recommended metrics, build interactive multi-widget BI dashboards without writing SQL, inspect human-readable *Explain My Numbers* breakdowns, apply backend-enforced multi-filters and chart cross-filtering, and export filtered reports to CSV or Excel.

---

## 1. Project Overview

Most beginner dashboard projects hardcode a single dataset schema or display static charts. **InsightForge** is designed as a multi-tenant, metadata-driven BI workspace:
- Every uploaded dataset is parsed, type-checked, and stored dynamically in normalized relational tables (`Dataset`, `DatasetColumn`, `DatasetRow`, `DatasetCell`).
- Metric calculations (`SUM`, `COUNT`, `COUNT_DISTINCT`, `AVG`, `MIN`, `MAX`) are constructed dynamically on the backend using the **JPA Criteria API** (`CriteriaBuilder` + `CriteriaQuery`) with strict server-side column whitelisting—never raw SQL string concatenation.
- Every displayed number includes an **Explain My Numbers** breakdown showing the exact calculation, source dataset, active filters, date range, cache status, and refresh timestamp.

---

## 2. Problem Statement & Objectives

### Problem Statement
Small and mid-sized teams frequently depend on manual spreadsheets, repetitive ad-hoc SQL queries, and static BI exports that lack transparency into how numbers were computed.

### Objectives
- **Eliminate manual SQL:** Let non-technical users explore uploaded CSV/XLSX datasets visually.
- **Automate schema & metric discovery:** Detect column types and recommend meaningful KPIs and visualizations using deterministic, rule-based metadata analysis.
- **Ensure data trustworthiness:** Pair every widget with *Explain My Numbers*, data freshness timestamps, and workspace audit trails.
- **Enforce enterprise security:** Isolate workspaces via stateless JWT authentication, BCrypt password hashing, and workspace-level RBAC (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`).

---

## 3. Main Features

- **Stateless JWT Authentication & Workspace RBAC:** Register, log in, and manage workspaces with role-based permissions (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`).
- **CSV & Excel (`.xlsx`) Ingestion & Schema Detection:** Validates file type and size (up to 10 MB), strips UTF-8 BOM, evaluates Excel formulas via Apache POI, normalizes currency/percentage values, and detects column types.
- **Automatic Metric Generation & Smart Visualization Recommendation:** Suggests KPIs, comparisons, compositions, and trends across 8 widget types (`KPI`, `BAR`, `HORIZONTAL_BAR`, `LINE`, `AREA`, `PIE`, `DONUT`, `TABLE`).
- **Full-Screen Enterprise BI Workspace:** Compact single-row header, horizontal executive KPI strip (up to 6 cards), balanced 12-column Primary Analytics grid, collapsible Detailed Insights section, and a toggleable Filter Bar.
- **Interactive Filtering & Cross-Filtering:** Searchable multi-select dropdowns (`IN`/`EQ`), text search (`CONTAINS`), numeric ranges (`GTE`/`LTE`), date presets (`Today`, `Yesterday`, `This Week`, `Last Week`, `This Month`, `Last Month`, `This Quarter`, `This Year`, `Custom`), cascading filter options, and click-to-cross-filter on charts.
- **Explain My Numbers:** Displays calculation formula summary, source dataset, grouping, applied filters, date range, cache hit status, and execution time.
- **Dashboard Customization:** `+ Add Insight`, three-dot widget menu (`Edit Widget`, `Change Visualization`, `Refresh`, `View Metric Details`, `Remove Widget`), drag-and-drop reordering, resizing, layout persistence, and dashboard duplication.
- **Filtered CSV & Excel Exports:** Streams UTF-8 CSV and multi-sheet formatted `.xlsx` workbooks that respect active dashboard filters and cross-filters.
- **Caffeine Caching & Audit Logging:** Caches repeated metric queries with isolated composite keys and records workspace configuration/membership changes.

---

## 4. How Automatic Metric Generation Works

InsightForge's automatic metric generator (`DatasetAnalysisService`) is **metadata-driven and rule-based** (it does not use generative AI or hardcoded dataset templates):
1. **Identifier exclusion:** Identifier-like columns (`id`, `*_id`, `email`, `phone`, `zip`, etc.) are excluded from `SUM`/`AVG` measures and categorical charts.
2. **Numeric columns:** Suggests `SUM` for volume/monetary measures (e.g., `Revenue`, `Total Sales`, `Quantity`) and `AVG` for rate/score/price/salary columns (e.g., `Unit Price`, `Performance Score`).
3. **Categorical columns:** Suggests `COUNT` (and grouped `SUM`/`AVG` across key numeric measures) for low-to-medium cardinality dimensions (e.g., `Category`, `Region`, `Order Status`, `Department`).
4. **Date columns:** Suggests time-series `LINE` and `AREA` trends over detected date columns (e.g., `Order Date`, `Joining Date`).

**Example (`InsightForge_Ecommerce_Orders.xlsx`):**
- `Total Records` → `COUNT(Order ID)` (`KPI`)
- `Total Revenue` → `SUM(Revenue)` (`KPI`)
- `Average Unit Price` → `AVG(Unit Price)` (`KPI`)
- `Revenue by Category` → `SUM(Revenue)` grouped by `Category` (`PIE`/`DONUT`)
- `Revenue Over Time` → `SUM(Revenue)` grouped by `Order Date` (`LINE`)

---

## 5. Dataset Ingestion & Schema Detection

`CsvParserService` handles both `.csv` (Apache Commons CSV) and `.xlsx` (Apache POI `XSSFWorkbook` + `FormulaEvaluator`):
- Rejects empty files, unsupported extensions, files over `10 MB`, duplicate/blank headers, and malformed CSV row lengths.
- Classifies each column into `NUMERIC`, `DATE`, `BOOLEAN`, `CATEGORICAL`, or `TEXT` based on parsed cell values (supporting `$`, `€`, `£`, `₹`, `%`, and common ISO/slash/dash date formats).
- Stores typed cell values (`textValue`, `numericValue`, `dateValue`, `booleanValue`) in PostgreSQL so dynamic queries run safely without altering database DDL.

---

## 6. Visualization Recommendation (`ChartRecommendationService`)

All **8 supported widget types** are selected dynamically from metric semantics and distinct category cardinality:
- **`KPI`:** Ungrouped scalar summary (`SUM`, `COUNT`, `COUNT_DISTINCT`, `AVG`, `MIN`, `MAX`).
- **`LINE` / `AREA`:** Ordered `DATE` groupings (`AREA` for `COUNT` volume trends, `LINE` for numeric measure trends).
- **`DONUT` / `PIE`:** Compact proportional breakdowns (`<= 5` categories for `COUNT` → `DONUT`; `<= 4` categories for `SUM` → `PIE`).
- **`HORIZONTAL_BAR`:** Rankings with many category labels (`> 7` distinct categories).
- **`BAR`:** Standard category comparisons (`2–7` categories).
- **`TABLE`:** Single-group summaries or detailed tabular breakdowns.

---

## 7. Interactive Dashboard & Explain My Numbers

- **Interactive Filters:** Clicking **Filters** in the dashboard header opens the dynamic filter bar built from the dataset's actual columns. Selecting values updates cascading options (`POST /api/dashboards/{id}/filters`) and recalculates all widgets and exports on the backend.
- **Chart Cross-Filtering:** Clicking any bar, donut/pie slice, line/area point, or table row filters all sibling widgets by that category; clicking again or removing the violet chip clears it.
- **Explain My Numbers:** Every widget includes an **Explain** button showing the exact safe query summary (no raw executable SQL exposed), dataset name, applied filters, date range, cache hit/miss, and calculation timestamp.

---

## 8. Technology Stack

| Layer | Technologies & Versions |
|---|---|
| **Backend** | Java 21 LTS, Spring Boot `3.5.16`, Spring Web, Spring Security, Spring Data JPA / Hibernate, Bean Validation, Spring Cache + Caffeine, `jjwt` `0.12.6`, Apache Commons CSV `1.12.0`, Apache POI (`poi-ooxml`) `5.4.0`, Springdoc OpenAPI `2.8.5` |
| **Database** | PostgreSQL (`dynamic_dashboard` in runtime), H2 (`MODE=PostgreSQL` for isolated automated tests) |
| **Frontend** | React `18.3.1`, TypeScript `5.7.2`, Vite `6.0.5`, Tailwind CSS `3.4.17`, Recharts `2.15.0`, React Router `6.28.0`, React Hook Form `7.54.2`, Zod `3.24.1`, Axios `1.7.9`, Lucide React `0.468.0` |
| **Testing** | JUnit 5, Mockito, Spring MockMvc, Vitest `2.1.8`, React Testing Library `16.1.0` |

---

## 9. System Architecture

```text
React + TypeScript SPA (Vite :5173)
        │  REST/JSON + Bearer JWT (Axios)
        ▼
Spring Security Filter Chain (JwtAuthenticationFilter -> Stateless Auth)
        │
        ▼
Thin REST Controllers (@Valid DTOs, RFC 9457 ProblemDetail Errors)
        │
        ▼
Transactional Services (DatasetService, DatasetAnalysisService, MetricService, DashboardService, ExportService)
        │  Caffeine Cache (@Cacheable)
        ▼
MetricQueryExecutor (JPA CriteriaBuilder / CriteriaQuery — zero SQL concatenation)
        │
        ▼
Spring Data JPA Repositories ──► PostgreSQL (dynamic_dashboard)
```

---

## 10. Project Folder Structure

```text
dynamic-dashboard-builder/
├── demo-datasets/                  # Sample .xlsx and .csv demonstration datasets
├── submission/                     # Internship submission presentation (.pptx)
├── src/main/java/com/dashboard/dynamicdashboard/
│   ├── config/                     # SecurityConfig, CacheConfig, OpenApiConfig, DatabaseSchemaCompatibilityConfig
│   ├── controllers/                # Auth, Workspace, Dataset, DatasetAnalysis, Metric, Dashboard, Widget, Export, AuditLog
│   ├── dto/                        # Java record request/response DTOs
│   ├── entities/                   # JPA entities (User, Workspace, WorkspaceMember, Dataset*, MetricDefinition, Dashboard, WidgetConfig, AuditLog)
│   ├── enums/                      # Role, WorkspaceRole, ColumnDataType, AggregationType, FilterOperator, WidgetType, AuditAction
│   ├── exceptions/                 # Custom exceptions + GlobalExceptionHandler (ProblemDetail)
│   ├── mappers/                    # Entity-to-DTO mappers
│   ├── repositories/               # Spring Data JPA repositories with JOIN FETCH / @EntityGraph
│   ├── security/                   # JwtService, JwtAuthenticationFilter, CustomUserDetailsService
│   └── services/                   # Core business logic, CsvParserService, MetricQueryExecutor, ExportService
├── src/main/resources/
│   └── application.properties      # Environment-variable-driven runtime config
├── src/test/                       # JUnit 5 unit & MockMvc integration tests (H2 isolated DB)
├── frontend/
│   ├── src/components/             # AppShell, WidgetChartRenderer, WidgetCard, DashboardFilterBar, Modals
│   ├── src/features/               # Landing, Login, Register, Overview, Workspaces, Datasets, MetricStudio, Dashboards, Audit, Settings
│   ├── src/services/api.ts         # Typed API client wrappers
│   └── src/utils/dashboardLayoutEngine.ts  # Shared global BI layout packing engine
├── .env.example                    # Safe template for required environment variables
└── pom.xml                         # Maven configuration (Java 21, Spring Boot 3.5.16)
```

---

## 11. Database Design & Schema Management

- **Entities:** `User`, `Workspace`, `WorkspaceMember`, `Dataset`, `DatasetColumn`, `DatasetRow`, `DatasetCell`, `MetricDefinition`, `Dashboard`, `WidgetConfig`, `AuditLog`.
- **Automatic Schema Updates:** `spring.jpa.hibernate.ddl-auto=update` creates and updates tables automatically on startup, and `DatabaseSchemaCompatibilityConfig` safely keeps PostgreSQL `CHECK` constraints synchronized for expanded enums (`DONUT`, `HORIZONTAL_BAR`, `AREA`, `COUNT_DISTINCT`, `DASHBOARD_DUPLICATED`) without deleting existing data.

---

## 12. Installation & Running Locally (Step-by-Step)

### Prerequisites
- **Java 21 LTS** (`java -version`)
- **PostgreSQL** (e.g., PostgreSQL 16/17 running on `localhost:5432`)
- **Node.js 18+ & npm** (`node -v`, `npm -v`)
- **Git** (`git --version`)

### Step 1: Clone the Repository
```powershell
git clone https://github.com/mehak-dange/dynamic-dashboard-builder.git
cd dynamic-dashboard-builder
git checkout feature/mikku
```

### Step 2: Create the PostgreSQL Database
Open `psql` or pgAdmin and run:
```sql
CREATE DATABASE dynamic_dashboard;
```

### Step 3: Start the Backend (Terminal 1 — Windows PowerShell)
Set environment variables in your PowerShell session (never commit real passwords or secrets; see `.env.example`):
```powershell
$env:DB_URL = "jdbc:postgresql://localhost:5432/dynamic_dashboard"
$env:DB_USERNAME = "postgres"
$env:DB_PASSWORD = Read-Host "Enter PostgreSQL password" -MaskInput
$env:JWT_SECRET = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
.\mvnw.cmd spring-boot:run
```
Backend starts on `http://localhost:8080`.

### Step 4: Start the Frontend (Terminal 2 — Windows PowerShell)
Open a **second** terminal in the project root:
```powershell
cd frontend
npm install
npm run dev
```
Frontend starts on `http://localhost:5173`.

---

## 13. First-Time Usage & Sample Datasets

1. Open `http://localhost:5173` and click **Get Started** / **Register** to create your account, then sign in.
2. Create or select a workspace in **Workspaces**.
3. Go to **Datasets** and upload one of the included sample datasets from `demo-datasets/`:
   - `demo-datasets/InsightForge_Ecommerce_Orders.xlsx` (`.csv` also available)
   - `demo-datasets/InsightForge_Retail_Sales.xlsx` (`.csv` also available)
   - `demo-datasets/InsightForge_Employee_Performance.xlsx` (`.csv` also available)
4. Click **Analyze & Generate Dashboard**, review the automatically suggested KPIs and charts, and click **Generate Dashboard**.
5. Explore **Filters**, **chart cross-filtering**, **Explain**, **+ Add Insight**, **Edit Layout**, and **CSV / Excel** exports.

---

## 14. API Documentation (Swagger / OpenAPI)

With the backend running, open:
- Swagger UI: `http://localhost:8080/swagger-ui.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`

| Domain | Endpoints |
|---|---|
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| **Workspaces** | `POST /api/workspaces`, `GET /api/workspaces`, `GET/PUT/DELETE /api/workspaces/{id}`, `GET /api/workspaces/{id}/overview`, `GET/POST/PUT/DELETE /api/workspaces/{id}/members` |
| **Datasets** | `POST /api/datasets/upload`, `GET /api/workspaces/{id}/datasets`, `GET /api/datasets/{id}`, `GET /api/datasets/{id}/preview`, `GET /api/datasets/{id}/analyze`, `GET /api/datasets/{id}/filter-options`, `DELETE /api/datasets/{id}` |
| **Metrics** | `POST /api/metrics`, `GET /api/workspaces/{id}/metrics`, `GET /api/datasets/{id}/metrics`, `GET/PUT/DELETE /api/metrics/{id}`, `POST /api/metrics/preview`, `POST /api/metrics/{id}/execute` |
| **Dashboards & Widgets** | `POST /api/dashboards`, `POST /api/dashboards/generate`, `POST /api/dashboards/{id}/duplicate`, `GET /api/workspaces/{id}/dashboards`, `GET/PUT/DELETE /api/dashboards/{id}`, `GET/POST /api/dashboards/{id}/filters`, `PUT /api/dashboards/{id}/layout`, `GET/POST /api/dashboards/{id}/widgets`, `PUT/DELETE /api/widgets/{id}`, `POST /api/widgets/{id}/refresh` |
| **Exports & Audit** | `GET/POST /api/dashboards/{id}/export/csv`, `GET/POST /api/dashboards/{id}/export/excel`, `GET /api/workspaces/{id}/audit-logs` |

---

## 15. Running Automated Tests

Automated backend tests run against an isolated in-memory **H2** database (`MODE=PostgreSQL` in `src/test/resources/application.properties`) and do not require live PostgreSQL credentials:

```powershell
# Backend (JUnit 5 + Mockito + MockMvc)
.\mvnw.cmd test

# Frontend (Vitest + React Testing Library + TypeScript production build)
cd frontend
npm test
npm run build
```

---

## 16. Troubleshooting & Security Notes

- **Port `8080` or `5173` already in use:** Stop the existing process or override `$env:SERVER_PORT` / `--port`.
- **PostgreSQL authentication failure:** Ensure `DB_PASSWORD` matches your local PostgreSQL user password and database `dynamic_dashboard` exists.
- **`JWT_SECRET` error on startup:** Ensure `JWT_SECRET` is at least 32 characters long.
- **Secrets policy:** Never commit `.env` files, database passwords, or JWT signing keys. Use `.env.example` as a reference template.

---

## 17. Application Screenshots

> *Placeholder: Add captured screenshots from `submission/screenshots/` or live browser verification before final PDF/ZIP packaging.*
> - **Full-Screen BI Dashboard (Executive KPIs + Primary Analytics + Detailed Insights)**
> - **Interactive Filters & Chart Cross-Filtering**
> - **Explain My Numbers Modal & Dataset Analysis**

---

## 18. Limitations & Future Enhancements

- **Single-Instance Caffeine Cache:** In-memory Caffeine caching targets single-JVM deployments; horizontal scaling would swap `CaffeineCacheManager` for Redis.
- **Stateless JWT Logout:** Tokens are cleared from browser `sessionStorage` on sign-out or `401`; adding a server-side token revocation list or refresh token rotation is planned for future hardening.
- **Future Scope:** Scheduled dataset refreshes, Redis distributed cache, PDF/PNG dashboard snapshot exports, and multi-dataset join views.
