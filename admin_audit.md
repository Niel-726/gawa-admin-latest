# GAWA Admin System — Technical Audit Report

**Date:** July 5, 2026  
**Audit Scope:** Full-stack web admin panel (backend Express API + React frontend + Supabase database)  
**Codebase Root:** `D:\CODES\gawa-admin`

---

## 1. Architecture Overview

### Stack
| Layer | Technology | Version |
|-------|-----------|---------|
| Backend runtime | Node.js | (engine not pinned in package.json) |
| Backend framework | Express | 4.22.2 |
| Database | PostgreSQL via Supabase | (managed) |
| ORM/Database client | `@supabase/supabase-js` | (latest) |
| Frontend framework | React | 18.3.1 |
| Build tool | Vite | 5.4.21 |
| Routing (frontend) | React Router DOM | 6.30.4 |
| Charts | Recharts | 2.15.4 |
| Icons | Lucide React | 1.17.0 |

### Entry Points
- **Backend:** `backend/server.js` — Express app, loads middleware (helmet, cors, morgan, JSON parser, audit logger), mounts routes at `/api`, registers 404 and global error handlers, listens on `PORT` (default 4000).
- **Frontend:** `frontend/src/main.jsx` → `frontend/src/App.jsx` — React app wrapped in `AuthProvider`, `SidebarProvider`, `NotificationProvider`, with React Router `<Routes>` for all admin pages.

### Routing Architecture
- **Backend routes** (`backend/routes/index.js`): Mounts 22 route modules under `/api`. Each module exports an Express `Router` with controller methods guarded by `authenticate` and `authorize` middleware.
- **Frontend routes** (`frontend/src/App.jsx`): 17 page routes wrapped in `<ProtectedRoute>` redirecting to `/login` if unauthenticated.

### Data Flow
```
Browser → Vite dev server (port 3000) → proxy /api → Express (port 4000) → Supabase REST
```

The backend uses a **service_role** Supabase client (`backend/db/supabase.js`) that bypasses Row-Level Security. All authorization happens in application middleware.

### Controller Pattern
Each controller (`backend/controllers/*.js`) follows a consistent pattern:
1. Extract query/body params with destructuring
2. Build a Supabase query with optional filters
3. Execute with `.range()` for pagination
4. Enrich response data (fetch related user names, camelCase conversion)
5. Return `{ data, pagination }` or `{ data }` shape

### Component Architecture (Frontend)
- **Common components** in `frontend/src/components/common/`: `DataTable`, `FilterBar`, `StatusBadge`, `StatCard`, `DetailPanel`, `NotesPanel`, `SearchBar`, `Pagination`, `EvidenceGallery`, `MessageThread`, `MessageComposer`, `ConfirmModal`, `Tabs`, `CaseTimeline`, `ChartCard`, `NotificationPanel`, `SeverityBadge`
- **Layout components** in `frontend/src/components/layout/`: `Layout`, `Sidebar`, `Header`, `Breadcrumbs`
- **Context providers**: `AuthContext`, `NotificationContext`, `SidebarContext`
- **API layer** in `frontend/src/api/`: 1 file per domain resource, using a shared `client.js` that wraps `fetch` with auth headers and error handling

### Database Schema
28 tables in `backend/db/schema.sql`: profiles, user_notes, categories, jobs, proposals, listings, rentals, transactions, fee_configs, galaw_points_packs, galaw_points_transactions, verifications, disputes, reports, appeals, reviews, conversations, conversation_participants, messages, questions, assessments, assessment_responses, incident_logs, user_incidents, trust_ledger, job_tasks, notifications.

---

## 2. Authentication & Authorization

### Authentication
- **Mechanism:** JWT via Supabase Auth (`supabase.auth.signInWithPassword`).
- **Middleware:** `authenticate` in `backend/middleware/auth.js`:
  1. Extracts `Bearer` token from `Authorization` header
  2. Verifies via `supabase.auth.getUser(token)` using an **anon key** client
  3. Fetches profile (role, name, etc.) from `profiles` table using service_role client
  4. Attaches `req.user` with `{ id, email, ...profile }`
- **Optional auth** (`optionalAuth`): Same flow but does not fail if token is missing — useful for public-facing endpoints.

### Authorization
- **Roles defined** in `backend/middleware/roles.js`: `admin` (level 100), `customer_support` (level 50)
- **Guard middleware:** `authorize(...allowedRoles)` — returns 403 if user's role is not in the allowed list
- **Restricted actions:** `SUPPORT_RESTRICTED_ACTIONS` array lists 13 actions customer_support cannot perform (e.g., `suspendUser`, `deleteAccount`, `issuePoints`, `exportIncidents`, `viewFinance`).
- **Role hierarchy** tracked via `ROLE_HIERARCHY` object but `hasMinRole` / `getRoleLevel` are exported yet **never actually used** in any route guard — authored but dead code.

### Gaps
1. **No session revocation mechanism** — tokens remain valid until expiry (default 24h). No blacklist/allowlist.
2. **No MFA** enforced for admin accounts.
3. **`optionalAuth` does not fetch profile data** — if a request comes through `optionalAuth` and the user exists, only `{ id, email }` is attached, not the full profile with role. Any route using `optionalAuth` + `authorize` would fail at 401 instead of the intended 403 (though no current route combines these).
4. **Role definition is incomplete** — the schema allows roles `admin, customer_support, client, talent, contractor, equipment_owner` but the roles middleware only defines `admin` and `customer_support`. The other roles are used by the public app but have no representation in admin auth.

---

## 3. Security Findings

### CRITICAL
| # | Finding | Location | Detail |
|---|---------|----------|--------|
| C1 | **Hardcoded JWT secret fallback** | `backend/config/index.js:7` | `jwtSecret: process.env.JWT_SECRET || 'gawa-admin-jwt-secret-change-in-production'` — If `JWT_SECRET` env var is not set, a hardcoded default is used that is visible in source control. An attacker who knows this value can forge JWTs. |
| C2 | **Service role key in source code** | `backend/config/index.js:15` | `supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY` — The service_role key has full database access and bypasses RLS. If leaked, attacker has unrestricted database access. The `.env` file is gitignored, but the key is passed to the client constructor at startup. |

### HIGH
| # | Finding | Location | Detail |
|---|---------|----------|--------|
| H1 | **No input validation on any endpoint** | All controllers | Request bodies are destructured and passed directly to Supabase queries. No schema validation (Zod, Joi, Yup). A malicious payload with unexpected types could cause database errors or logic bypasses. Example: `backend/controllers/disputes.js:73` — `status`, `resolution`, `assignedTo`, `notes` are accepted without validation. |
| H2 | **No rate limiting** | `backend/server.js` | No middleware like `express-rate-limit` is configured. The login endpoint and all mutation endpoints are unprotected against brute force / DoS. |
| H3 | **Vite dev server CORS** | `frontend/vite.config.js:11` | Dev proxy targets `http://localhost:4000` hardcoded. In production, the built frontend would need CORS configured on the Express side. |

### MEDIUM
| # | Finding | Location | Detail |
|---|---------|----------|--------|
| M1 | **CORS origin default** | `backend/config/index.js:9` | `corsOrigins: process.env.CORS_ORIGINS || 'http://localhost:3000'` — In production, if `CORS_ORIGINS` is not set, only localhost:3000 is allowed. This is safe for production but could cause unexpected failures in deployment. |
| M2 | **Error details leaked in dev mode** | `backend/server.js:33` | `config.nodeEnv === 'development' ? err.message : 'Something went wrong'` — While intentional, this is a reminder that dev mode should never be used in production. |
| M3 | **SQL injection surface via dynamic filters** | Multiple controllers | Query filters are built by string concatenation of query params directly into Supabase filter calls (`.eq('status', status)`). While Supabase client parameterizes these, the lack of validation means unexpected filter values could cause unintended queries. |

### LOW
| # | Finding | Location | Detail |
|---|---------|----------|--------|
| L1 | **In-memory audit logs** | `backend/middleware/auditLogger.js:1` | `const auditLogs = [];` — All audit entries are stored in a JavaScript array. Lost on server restart. No persistence, no query API exposed to frontend. |
| L2 | **No HTTPS enforcement** | `backend/server.js` | Express serves plain HTTP. No HTTPS redirection middleware. |
| L3 | **No Content Security Policy** | `backend/server.js:13` | Helmet is used with defaults, which includes CSP, but the frontend imports Google Fonts via `@import url(...)` in `global.css:1` which may conflict with default CSP directives. |
| L4 | **No Helmet configuration overrides** | `backend/server.js:13` | `app.use(helmet())` uses default settings. No custom CSP, HSTS, or referrer-policy configuration tailored to the application. |

### VULNERABILITY REPORT (Dependencies)
| Severity | Package | Issue | Fixed In |
|----------|---------|-------|----------|
| HIGH | esbuild (via vite) ≤0.24.2 | Any website can send requests to the dev server and read response | vite@6.4.2+ / esbuild@0.25.0+ |
| MODERATE | vite ≤6.4.2 | Depends on vulnerable esbuild | vite@6.4.2+ |

**Note:** These are dev dependencies. Production builds are not affected, but the dev server is vulnerable during development.

---

## 4. Code Quality

### Dead Code / Unused Exports
| # | Finding | Location |
|---|---------|----------|
| D1 | **Duplicate audit logger** | `backend/middleware/auditLogger.js` and `backend/utilities/auditLogger.js` are nearly identical (different function names: `createAuditLog` vs `createAuditLogEntry`, `getAuditLogs` vs `queryAuditLogs`). Only `middleware/auditLogger.js` is imported (`server.js:6`). The `utilities/` copy is dead code. |
| D2 | **Unused role helpers** | `backend/middleware/roles.js:34-40` — `getRoleLevel` and `hasMinRole` are exported but never imported or used anywhere in the codebase. Only `ROLES`, `authorize`, and `restrictSupportActions` are used. |
| D3 | **Unused frontend components** | Several components in `frontend/src/components/common/` (`CaseTimeline`, `ChartCard`, `ConfirmModal`, `EvidenceGallery`, `MessageComposer`, `MessageThread`, `NotificationPanel`, `SeverityBadge`, `Tabs`) are created but some may not be imported on any page. `CaseTimeline` in particular is not imported in any page file. |

### Inconsistent Patterns
| # | Finding | Detail |
|---|---------|--------|
| P1 | **Error handling inconsistency** | Some controllers use `status(500).json({ error: error.message })`, others use `status(500).json({ error: 'Internal server error' })` wrapping the message. The `express-async-errors` package catches unhandled promise rejections but individual try/catch patterns vary. |
| P2 | **`select('*')` everywhere** | All database queries use `.select('*')` instead of selecting only needed columns. This fetches all columns on every query, increasing payload size and preventing DB index-only scans. |
| P3 | **Mixed response shapes** | Most endpoints return `{ data, pagination }` for lists and `{ data }` for single items. But some (like `messages.js`) return `{ data: {...}, message: '...' }` consistently. The `useApiData` hook in the frontend expects `r?.data ?? r`, handling both. |
| P4 | **Snake_case ↔ camelCase** | Database uses `snake_case`, the frontend expects `camelCase`. Each controller manually applies `toCamelCase()` via a helper or inline mapping. The translation is inconsistent — some controllers map fields explicitly, others use the generic helper. |

### Missing Error Handling
| # | Finding | Location |
|---|---------|----------|
| E1 | **No 400 validation responses** | Many `POST`/`PUT` endpoints accept body parameters but do not validate presence or type before querying. Missing required fields result in a 500 error from Supabase rather than a 400. |
| E2 | **`NotesPanel` local state only** | `frontend/src/components/common/NotesPanel.jsx` — Notes are kept in local React state. Adding a note triggers `onAddNote` prop (parent-side handler), but no page persists notes to the backend. The `user_notes` table exists in the schema but has no API endpoints or frontend integration. |
| E3 | **No frontend retry/offline handling** | The API client (`frontend/src/api/client.js`) has no retry logic, no request queuing, no offline detection. Network failures surface as generic errors. |

### Frontend Quality
| # | Finding | Detail |
|---|---------|--------|
| F1 | **No PropTypes or TypeScript** | No type checking anywhere in the frontend. Component props are documented only by usage. |
| F2 | **Hardcoded status mappings** | Several pages have inline status-to-color/icon mappings duplicated across components instead of shared from a utility. |
| F3 | **`global.css` has `@import` in CSS file** | `frontend/src/styles/global.css:1` uses `@import url(...)` which is slower than `<link>` in HTML and blocks rendering. Should be moved to `index.html`. |

---

## 5. Performance Concerns

### N+1 Query Patterns
| # | Finding | Location | Detail |
|---|---------|----------|--------|
| N1 | **Enrichment pattern causes N+1** | `backend/controllers/disputes.js:48`, `backend/controllers/verifications.js:40`, `backend/controllers/messages.js:32-43` | Each controller fetches related user names by first querying the main table, then iterating results to collect user IDs, then making a second query to `profiles`. While not a true N+1 (it's 1+1), the pattern is repeated in every "detail" endpoint and could be batched with a Supabase join. |
| N2 | **Conversation list iterates for participants** | `backend/controllers/messages.js:28-43` | Each conversation in a list result triggers 2 additional queries (one for participants, one for names). For 20 conversations, that's 41 queries. |

### Database
- **Indexes:** Comprehensive — all foreign keys, filter columns, and sort columns have indexes. 40+ indexes defined. **Good.**
- **Pagination:** All list endpoints use `.range(offset, offset + limit - 1)` with `count: 'exact'`. **Good.**
- **No full-text search indexes** — The schema has `text[]` arrays (skills, evidence) but no GIN indexes for array containment queries.
- **No `updated_at` trigger** — Some tables have `updated_at` columns (profiles, jobs, disputes, trust_ledger) but there is no database trigger to auto-update them. Updates are done manually in controller code.

### Frontend
- **Code splitting:** Vite is configured with `manualChunks` splitting React, Recharts, and Lucide into separate vendor chunks. **Good.**
- **No lazy loading:** All page components are eagerly imported in `App.jsx`. Using `React.lazy()` with Suspense would reduce initial bundle size.
- **Images:** Evidence images in `EvidenceGallery.jsx` are rendered without `loading="lazy"` attributes.
- **CSS:** No CSS purging configured. All styles from all modules are included in the build.

---

## 6. Dependency Audit

### Backend (`backend/package.json`)

| Package | Version | Latest | Status |
|---------|---------|--------|--------|
| `express` | 4.22.2 | 5.2.1 | Outdated (major) |
| `helmet` | 7.2.0 | 8.2.0 | Outdated (major) |
| `cors` | ^2.8.5 | 2.8.5 | Current |
| `morgan` | ^1.10.0 | 1.10.0 | Current |
| `dotenv` | 16.6.1 | 17.4.2 | Outdated (minor) |
| `express-async-errors` | ^3.1.1 | 3.1.1 | Current |
| `@supabase/supabase-js` | (not pinned) | — | Unknown version |

**Vulnerabilities:** 0 known (backend).

### Frontend (`frontend/package.json`)

| Package | Version | Latest | Status |
|---------|---------|--------|--------|
| `react` | 18.3.1 | 19.2.7 | Outdated (major) |
| `react-dom` | 18.3.1 | 19.2.7 | Outdated (major) |
| `react-router-dom` | 6.30.4 | 7.18.1 | Outdated (major) |
| `recharts` | 2.15.4 | 3.9.2 | Outdated (major) |
| `lucide-react` | 1.17.0 | 1.23.0 | Outdated (minor) |
| `vite` | 5.4.21 | 8.1.3 | Outdated (major) |
| `@vitejs/plugin-react` | 4.7.0 | 6.0.3 | Outdated (major) |

**Vulnerabilities:** 2 (1 HIGH, 1 MODERATE) via esbuild/vite dev server.

### Notes
- `express` v5 is a major breaking change (removes some middleware signatures, changes error handling).
- `react-router-dom` v7 requires data router APIs (lazy routes, loaders, actions).
- `recharts` v3 has breaking API changes.
- `vite` v8 requires Node.js 22+.

---

## 7. Technical Debt

### Architecture-Level
| # | Item | Impact |
|---|------|--------|
| T1 | **No test suite** — zero unit, integration, or E2E tests | Every change risks regression. No CI safety net. |
| T2 | **No CI/CD pipeline** — no GitHub Actions or similar configuration | No automated deployment, no lint/type checks, no test runner. |
| T3 | **No migration system** — single `schema.sql` file with `create if not exists` | Cannot rollback changes. Schema drift between environments is inevitable. Adding new columns requires manual coordination. |
| T4 | **No TypeScript** — entire codebase is plain JavaScript | No compile-time type safety. Refactoring is risky. IDE autocomplete is limited. |
| T5 | **No request validation library** — no Zod/Joi/Yup | Every new endpoint must manually validate inputs, leading to inconsistency and bugs. |

### Backend
| # | Item | Impact |
|---|------|--------|
| T6 | **Audit logs lost on restart** — in-memory array | No audit trail persistence. Compliance issue if audit logs are required. |
| T7 | **Duplicate audit logger files** — 2 nearly identical implementations | Confusion. Dead code. If someone updates one file thinking it's in use, the other remains stale. |
| T8 | **Manual `updated_at` management** — no DB trigger | Any code path that forgets to set `updated_at` leaves stale timestamps. |
| T9 | **No database-level cascades on some FKs** — Some foreign keys lack `on delete cascade` | Example: `disputes.assigned_to` references `profiles(id)` without cascade. Deleting a profile could leave orphaned references. |

### Frontend
| # | Item | Impact |
|---|------|--------|
| T10 | **No lazy loading** — eager imports of all pages | Larger initial bundle. Slower first paint. |
| T11 | **Notes not persisted** — `NotesPanel` uses local state | Notes added by admins are lost on page refresh. The `user_notes` table exists but has no API integration. |
| T12 | **No error boundaries** — no `ErrorBoundary` components | A runtime error in any page can crash the entire React app (blank screen). |
| T13 | **Duplicate status mappings** — color/icon logic repeated across pages | Inconsistent styling. Harder to maintain. |

### Schema / Database
| # | Item | Impact |
|---|------|--------|
| T14 | **Missing GIN indexes on `text[]` columns** | Skills arrays and evidence arrays cannot be efficiently queried. |
| T15 | **`text[]` for evidence instead of a separate table** | No metadata per evidence item (upload date, uploader, file size). Harder to query. |
| T16 | **No `updated_at` trigger function** | Manual updates are fragile. A dedicated `updated_at_column()` trigger function would be more reliable. |

---

## 8. Prioritized Findings

### Critical (Immediate Action Required)
| ID | Finding | File:Line | Recommended Fix |
|----|---------|-----------|----------------|
| C1 | Hardcoded JWT secret fallback | `backend/config/index.js:7` | Remove the fallback. Crash on startup if `JWT_SECRET` is not set: `require('crypto').randomBytes(64).toString('hex')` as last-resort fallback OR `throw` if missing. |
| C2 | Service role key exposure risk | `backend/config/index.js:15` | Ensure `.env` is never committed. Add a startup check that fails if `SUPABASE_SERVICE_ROLE_KEY` is missing or equals a known default. |

### High (Address Within 1-2 Sprints)
| ID | Finding | File:Line | Recommended Fix |
|----|---------|-----------|----------------|
| H1 | No input validation on any endpoint | All controllers | Install `zod` and add validation schemas to all mutation endpoints. Return 400 with structured error on failure. |
| H2 | No rate limiting | `backend/server.js` | Add `express-rate-limit` middleware, particularly on `/api/auth/*` and all mutation endpoints. |
| H3 | N+1 enrichment queries | `backend/controllers/messages.js:32-43` | Restructure to batch-load all participants for all conversations in a single query, or use a Supabase join. |
| V1 | High-severity vite/esbuild vulnerability | `frontend/package.json` | Update vite to ^6.4.2 or migrate to v7/v8. |
| T1 | No test suite | Entire codebase | Start with integration tests for the 5 most critical controllers (auth, users, disputes, transactions, jobs). |

### Medium (3-4 Sprints)
| ID | Finding | File:Line | Recommended Fix |
|----|---------|-----------|----------------|
| M1 | Duplicate audit logger files | `backend/middleware/auditLogger.js`, `backend/utilities/auditLogger.js` | Delete `backend/utilities/auditLogger.js`. Update any stray imports. |
| M2 | No HTTPS or HSTS | `backend/server.js` | Add HTTPS support or trust proxy headers in production. Add `helmet({ hsts: ... })`. |
| M3 | In-memory audit logs, no persistence | `backend/middleware/auditLogger.js:1` | Write audit entries to the `incident_logs` database table instead of an in-memory array. Expose a GET endpoint for viewing logs. |
| M4 | No lazy loading for pages | `frontend/src/App.jsx` | Convert all route imports to `React.lazy()` with `<Suspense>`. |
| M5 | Notes not persisted | `frontend/src/components/common/NotesPanel.jsx` | Create backend endpoints for `user_notes` CRUD. Wire up the NotesPanel to call the API. |
| M6 | Unused role helpers | `backend/middleware/roles.js:34-40` | Either use `hasMinRole`/`getRoleLevel` in route guards, or remove them. |
| M7 | No error boundaries | `frontend/src/App.jsx` | Add a top-level `<ErrorBoundary>` and per-page boundaries for critical sections (dashboard, user detail, dispute detail). |
| M8 | CSS `@import` blocks rendering | `frontend/src/styles/global.css:1` | Move the Google Fonts `<link>` into `index.html`. |
| M9 | Outdated major deps (react 18→19, router 6→7, recharts 2→3) | `frontend/package.json` | Plan a migration sprint. These are major versions with breaking changes. |
| M10 | No `loading="lazy"` on evidence images | `frontend/src/components/common/EvidenceGallery.jsx:17` | Add `loading="lazy"` attribute to the `<img>` tag. |

### Low (Nice-to-Have / Tech Debt)
| ID | Finding | File:Line | Recommended Fix |
|----|---------|-----------|----------------|
| L1 | `select('*')` everywhere | All controllers | Refactor to select only the columns each endpoint needs. |
| L2 | No full-text search indexes | `backend/db/schema.sql` | Add GIN indexes on `text[]` columns (profiles.skills, listings.images, etc.). |
| L3 | No `updated_at` trigger | `backend/db/schema.sql` | Add a `moddatetime` trigger function and apply it to all tables with `updated_at` columns. |
| L4 | Evidence stored as `text[]` | `backend/db/schema.sql` (verifications, disputes) | Consider a separate `evidence_files` table with metadata (uploaded_at, uploaded_by, file_size, mime_type). |
| L5 | No PropTypes or TypeScript | Frontend | Consider a gradual TypeScript migration starting with `frontend/src/api/` and `frontend/src/utils/`. |
| L6 | Dead component: `CaseTimeline` | `frontend/src/components/common/CaseTimeline.jsx` | Remove if not used, or integrate into dispute/appeal detail pages. |

---

## Summary

The GAWA Admin system is a well-structured admin panel built on a solid stack (Express + Supabase + React). The architecture is clean, with clear separation between routes, controllers, and API layers. The database schema is comprehensive with proper indexing on all foreign keys and filter columns.

**Critical issues** are limited to the hardcoded JWT secret fallback — this must be fixed before any production deployment. **High-priority** concerns center on input validation (entirely absent), rate limiting (missing), and the N+1 enrichment query pattern that will cause performance degradation as data grows.

**Code quality** is generally good with consistent patterns across controllers. The main areas of technical debt are the lack of a test suite, no CI/CD, the duplicate audit logger files, and in-memory-only audit logging. The frontend is well-structured with sensible code splitting in the build configuration but could benefit from lazy-loaded routes and error boundaries.

**Overall assessment:** The system is prototype-to-early-production quality. It needs approximately 2-3 sprints of hardening (security, testing, persistence) before it's suitable for production use at scale.

---

*Audit performed by automated analysis of the codebase on July 5, 2026.*
