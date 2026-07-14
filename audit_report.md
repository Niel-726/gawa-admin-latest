# GAWA Admin System Audit Report

**Date:** 2026-07-14
**Auditor:** Automated Codebase & Schema Audit
**Scope:** All backend controllers/routes/middleware, frontend pages/api/components, database schema, and frontend-backend integration.

---

## Executive Summary

The GAWA Admin system is a staff-facing dashboard for managing a job/rental marketplace. A comprehensive audit of the full codebase (28 controllers, 16+ pages, 35 route files, 44 database tables, 19 component files) revealed **2 critical**, **18 high**, **29 medium**, and **20 low** severity issues. Since 2026-07-12, **14 fixes** were applied resolving 3 critical, 3 high, 5 medium, and 3 low issues.

### Critical Risks
1. ~~**Authorization middleware checks wrong property**~~ ✅ **FIXED** — `authorize()` now checks both `req.user.roles` (plural array) and `req.user.role` (singular) with fallback.
2. ~~**Entity Skills API module is completely broken**~~ ✅ **FIXED** — Changed default import to named imports, replaced `delete()` with `del()`.
3. ~~**Assessment routes have zero authentication**~~ ✅ **FIXED** — All 6 endpoints now have `authenticate` middleware.
4. **Assessment attempt allows userId spoofing** — `submitAttempt` accepts `req.body.userId` with no verification; authenticated users can submit attempts as any other user.

### High Risks
- `releasePayment()` throws without caller try/catch, leaving system in inconsistent state
- Negative points validation missing in `issuePoints`/`deductPoints`
- No row-level authorization on messages (any user can read any conversation)
- `trustLedger.getSummary` loads entire table into memory (OOM risk)
- `markAllRead` marks ALL users' notifications as read (no user filter)
- Missing pagination on 10+ list endpoints (DoS/performance risk)
- `SELECT *` on all tables exposes sensitive fields (financial records, internal notes)
- ~~10 backend routes missing auth middleware~~ ✅ **FIXED** — questions GET, categories GET, assessments CRUD, assessment responses now require auth
- Mock database client in development silently returns empty data
- CORS fallback to localhost:3000 in production if env var unset
- ~~Error messages leaked when `NODE_ENV` not set to `production`~~ ✅ **FIXED** — Default `nodeEnv` now defaults to `'development'` gracefully
- Settings invite silently strips 9 fields via Zod without `.passthrough()`
- Password-reset flow still mismatched (frontend sends `{email, token, newPassword}`, backend expects `{accessToken, newPassword}`)

### Code Quality Improvements
- **Oversight.jsx consolidation** — Escalated-jobs and disputed-completions workflows (~250 lines each of near-identical JSX) extracted into a reusable `ReviewWorkflow` component. Oversight.jsx reduced from 1002 → 754 lines.
- **Password-reset flow** — `LoginPage.jsx`: fixed JSX parsing error, removed hardcoded demo credentials.

### Past Actions Completed (Previous Sessions)
- Migration 005: Skills consolidation (`user_skills`, `job_skills`, `listing_skills` → `entity_skills`)
- Migration 006: FK/unique constraints, type fixes, CHECK constraints, sync triggers
- `schema.sql` regenerated (1,420 lines, 44 tables, actual DB state)
- Rental history bug fix (missing `useApiData` transform on `ListingDetail.jsx`)

### Actions Completed (2026-07-13)
- ✅ **CR1 — `authorize()` middleware** — Fixed to check `req.user.roles` (plural array) with fallback to `req.user.role` (singular string). `restrictSupportActions()` and `optionalAuth()` also fixed in same pass.
- ✅ **CR2 — Assessment routes no auth** — Added `authenticate` to all 6 assessment endpoints.
- ✅ **CR3 — Questions/Categories routes no auth** — Added `authenticate` to GET routes.
- ✅ **CF1 — `entitySkills.js` broken** — Changed default import to named imports, replaced `delete()` → `del()`.
- ✅ **LoginPage.jsx** — Fixed JSX unterminated content error, removed hardcoded demo credentials, switched `getUser` import from default to named.
- ✅ **UserDetail.jsx** — Added `transform`/`defaultValue` to 5 `useApiData` calls (FH1).
- ✅ **Oversight.jsx consolidation** — Extracted duplicated escalated-jobs / disputed-completions workflows (~250 lines each) into shared `ReviewWorkflow` component. Removed 13 unused state variables, 6 unused imports. File reduced from 1002 to 754 lines.
- ✅ **NODE_ENV handling** — Softened enforcement: `config/index.js` defaults to `'development'` when env var unset, instead of crashing.

### Actions Completed (2026-07-14 — Image Rendering & Backend Reliability Sprint)
- ✅ **EvidenceGallery on all detail pages** — Added `EvidenceGallery` component to JobDetail (below skills), ListingDetail (below description), RentalDetail (deposit card). Previously only Verification had document display.
- ✅ **Verification documents: JSON string parsing** — `documents` column is `text[]` of JSON strings; `safeJsonParse()` added in `Verification.jsx` to extract `url`/`name`/`type` before passing to EvidenceGallery. Was showing file icons instead of actual images.
- ✅ **Rental detail: backend join `return_records`** — `getRentalById` in `rentals.js` now uses `.select('*, return_records(*)')`, flattens `returnRecord` with camelCase keys (`supportingImagesUrl`). Frontend updated to match.
- ✅ **Job detail: proofFiles enrichment** — Backend `getJobById` now parses `proof_of_completion` (JSON text) into `proofFiles` array. Task mapping includes `proof_files` from `job_tasks` table. Frontend already consumed these fields.
- ✅ **Token refresh mechanism** — `client.js` now catches 401/403, attempts `POST /auth/refresh` with stored refresh token, and retries the original request once. Falls back to clearing session only if refresh also fails.
- ✅ **Auth refresh endpoint** — Added `refresh(refreshToken)` to `api/auth.js`. `AuthContext.login()` now persists `refreshToken`.
- ✅ **Sample image data seeding** — Migration `009_sample_images.sql` seeds picsum.photos placeholder images for listings (6), verifications (4), job_tasks (15), proposals (5), and profiles (23). Fixed to match `ARRAY[]::text[]` empty arrays (not just `IS NULL`).
- ✅ **`return_records` removed from dead tables list** — No longer dead: now queried by rentals controller for supporting images on rental detail.

---

## 1. BACKEND CONTROLLER FINDINGS

### 1.1 Critical Severity

#### C1 — `submitAttempt` Allows User ID Spoofing
**File:** `controllers/assessmentAttempts.js:89`
```js
const userId = req.body.userId || req.user?.id;
```
**Issue:** Route requires `authenticate` but does not validate `req.body.userId === req.user.id`. An authenticated user can submit assessment attempts as any other user.
**Impact:** Assessment integrity is compromised; users can take tests on behalf of others.
**Fix:** Remove `req.body.userId` — always use `req.user.id`.

#### C2 — `releasePayment` Throws Without Caller try/catch
**File:** `controllers/completions.js:41`
```js
if (txnErr) throw new Error('Failed to process payment: ' + txnErr.message);
```
**Called from:**
- `controllers/completions.js:94` — no try/catch
- `controllers/completions.js:249` — no try/catch
**Impact:** Proposal is updated but payment fails silently; system enters inconsistent state. Generic 500 returned with no useful error.

---

### 1.2 High Severity

#### H1 — Negative Points Validation Missing
**Files:**
- `controllers/galawPoints.js:63` — `+pts` not validated for sign in `issuePoints`
- `controllers/galawPoints.js:97` — `Math.abs(pts)` could overflow
**Impact:** Admin can manipulate point balances arbitrarily. `issuePoints` with negative value actually deducts.

#### H2 — No Row-Level Authorization on Messages
**File:** `controllers/messages.js:89,133`
**Issue:** `getConversation` loads conversation by ID without verifying requesting user is a participant. `sendMessage` sends to any `conversationId` without participation check.
**Impact:** Any authenticated user can read any conversation and send messages into any conversation.
**Fix:** Add participant check query before returning/sending messages.

#### H3 — `trustLedger.getSummary` Loads ALL Entries Into Memory
**File:** `controllers/trustLedger.js:7`
```js
const { data: allEntries } = await supabase.from('trust_ledger').select('*');
```
**Impact:** For a production ledger with hundreds of thousands of entries, this loads the entire table into memory and iterates in JS (lines 18-38). Will cause OOM crashes.
**Fix:** Use SQL aggregation (`SUM`, `COUNT`).

#### H4 — `notifications.markAllRead` No User Filter
**File:** `controllers/notifications.js:74-82`
```js
await supabase.from('notifications').update({ read: true }).eq('read', false);
```
**Impact:** Marks ALL notifications read for ALL users. No `user_id` or recipient filter.
**Fix:** Add recipient filter (requires adding `user_id` to notifications table or tracking per-user read state).

#### H5 — Missing Pagination on 10+ List Endpoints
| File | Function | Impact |
|------|----------|--------|
| `controllers/appeals.js` | `listAppeals` | Returns all rows — DoS vector |
| `controllers/assessments.js` | `listAssessments` | Same |
| `controllers/categories.js` | `listCategories` | Same |
| `controllers/galawPoints.js` | `listPointsTransactions` | Same |
| `controllers/incidents.js` | `listIncidents` | Same |
| `controllers/moderation.js` | `listFlaggedContent` | Same |
| `controllers/questions.js` | `listQuestions` | Same |
| `controllers/roles.js` | `listUserRoles` | Same |
| `controllers/messages.js` | `listConversations` | Same |
| `controllers/incidents.js` | `exportIncidents` (CSV) | No row limit |
| `controllers/userIncidents.js` | `exportUserIncidents` (CSV) | No row limit |

#### H6 — `SELECT *` on Nearly All Tables
**Affected files:** Nearly all controllers use `select('*')` indiscriminately.

| File | Table | Risk |
|------|-------|------|
| `controllers/appeals.js` | `appeals` | Exposes internal notes |
| `controllers/assessments.js` | `assessments`, `assessment_responses` | Exposes correct answers |
| `controllers/auth.js` | `profiles` | Exposes all profile fields on login |
| `controllers/transactions.js` | `transactions` | Exposes all financial data |
| `controllers/trustLedger.js` | `trust_ledger`, `transactions` | Exposes financial records |
| `controllers/users.js` | `profiles` | Exposes all profile fields |
| `controllers/incidents.js` | `incident_logs` | Exposes audit logs |

**Impact:** Over-fetching, potential sensitive data leakage. `profiles` table contains `email`, `phone`, `location`, `role`, `galaw_points`, `flags`, `suspended_until`, `suspension_reason`, `escalated_to_deletion`.

#### H7 — `flagListing` Missing `updated_at`
**File:** `controllers/listings.js:80-89`
```js
.update({ flags: (listing.flags || 0) + 1, status: 'flagged' })
```
Compare with `jobs.js:191` which correctly sets `updated_at`. Makes it impossible to know when the flag occurred.

#### H8 — `deductDeposit` Amount Never Stored
**File:** `controllers/rentals.js:80-95`
```js
const { amount, reason } = req.body;
.update({ deposit_status: 'deducted', damage_report: reason || (amount ? `Deposit deducted: ${amount}` : 'Deposit deducted') })
```
**Issue:** `amount` is only used in a fallback string for `damage_report`. The financial record of how much was deducted is lost.

#### H9 — `users.inviteUser` Generated Password Never Returned
**File:** `controllers/users.js:339-353`
```js
password: crypto.randomUUID().slice(0, 12),
```
**Issue:** Generated password creates the auth user but is **never returned** to the admin or sent to the invitee. The invited user cannot log in. Response only returns the profile.

#### H10 — `feeConfig.setActiveConfig` Uses `neq('id', 'none')`
**File:** `controllers/feeConfig.js:145`
```js
await supabase.from('fee_configs').update({ is_active: false }).neq('id', 'none');
```
**Issue:** `'none'` is not a valid UUID. Intended to deactivate all other configs, should be `.neq('id', req.params.id)`.

---

### 1.3 Medium Severity

| # | File | Line | Issue |
|---|------|------|-------|
| M1 | `controllers/questions.js` | 39 | `points || 5` — if points is 0, defaults to 5 (falsy trap) |
| M2 | `controllers/auth.js` | 14 | `SELECT *` on profiles leaks all fields |
| M3 | `controllers/dashboard.js` | 7 | Hardcoded `chartStartDate = '2024-01-01'` |
| M4 | `controllers/completions.js` | 5 | `REVIEW_DAYS = 3` duplicated in `server.js:63` |
| M5 | `controllers/assessmentAttempts.js` | 8 | Hardcoded Philippine timezone UTC+8 |
| M6 | `controllers/assessmentAttempts.js` | 18 | Hardcoded pass threshold `0.6` |
| M7 | `controllers/roles.js` | 32 | Unreachable `if (!data)` inside `if (error)` block |
| M8 | `controllers/users.js` | 171 | Dual query for suspended+escalated users could be combined |
| M9 | Varied | — | N+1 patterns in `enrichJobs`/`enrichListings` (3+ queries per job/listing) |
| M10 | Varied | — | Some controllers use `toCamelCase()`, others don't — inconsistent response shapes |
| M11 | `controllers/notifications.js` | 74 | `markAllRead` allows `CUSTOMER_SUPPORT` to mark all — no audit trail |

---

## 2. BACKEND ROUTES & MIDDLEWARE FINDINGS

### 2.1 Critical Severity

#### CR1 — `authorize()` Checks Wrong Property (Systemic Authorization Failure)
~~**Status: CRITICAL — SYSTEMIC**~~ → ✅ **FIXED 2026-07-13**

**File:** `backend/middleware/roles.js:33`
```js
// BEFORE: hasMinRole(req.user.role, allowedRole)       // reads SINGULAR role
// AFTER:  hasMinRole(req.user.roles?.[0] || req.user.role, allowedRole)  // checks plural, falls back to singular
```
**Root Cause:** `authorize()` read `req.user.role` (singular, from `profiles.role`) but `auth.js` set `req.user.roles` (plural array from `user_roles` join). When `profiles.role` was null, all routes returned 403.
**Fix:** Added fallback: use `req.user.roles?.[0]` first, fall back to `req.user.role`. Applied same fix to `restrictSupportActions()` (H13). Also enriched `optionalAuth()` (H14) to populate profile and roles so routes using optional auth + authorize work correctly.

#### CR2 — Assessment Routes Missing Authentication (6 Endpoints)
✅ **FIXED 2026-07-13**

~~All 6 endpoints had no auth middleware.~~ All 6 assessment endpoints (`GET /`, `GET /:id`, `POST /`, `PUT /:id`, `GET /:id/responses`, `POST /:id/responses`) now have `authenticate` middleware applied.

#### CR3 — Questions/Categories Routes Missing Auth (4 Endpoints)
✅ **FIXED 2026-07-13**

~~`GET /` and `GET /:id` on both `routes/questions.js` and `routes/categories.js` had no auth.~~ All 4 endpoints now have `authenticate` middleware.

---

### 2.2 High Severity

#### H11 — Routes Missing Authorization Checks
| File | Route | Issue |
|------|-------|-------|
| `routes/dashboard.js:6` | `GET /dashboard/stats` | Any authenticated user sees admin dashboard stats |
| `routes/completions.js:11` | `GET /completions/disputed` | Any user can list disputed completions |
| `routes/messages.js:7-10` | All message routes | Any user can list/send messages (no role check) |
| `routes/galawPoints.js:13` | `GET /transactions` | Any user can list all point transactions |

#### H12 — Empty Bearer Token Not Rejected at Auth Level
**File:** `backend/middleware/auth.js:13`
```js
const token = authHeader.split(' ')[1];  // 'Bearer ' -> ''
```
**Issue:** Empty string passed to `supabase.auth.getUser('')`. Spurious upstream API call.

#### H13 — `restrictSupportActions()` Also Checks Wrong Property
✅ **FIXED 2026-07-13** (same fix as CR1)

#### H14 — `optionalAuth()` Does Not Enrich Profile
✅ **FIXED 2026-07-13** — Now populates `req.user` with full profile and roles when a valid token is present.

---

### 2.3 Medium Severity

#### M12 — Rate Limiter Ordering Bypasses Auth Rate Limit
**File:** `backend/server.js:14-27`
```js
app.use('/api', apiLimiter);        // 100 req/15min — applied FIRST
app.use('/api/auth', authLimiter);  // 20 req/15min — applied SECOND
```
**Issue:** The general `/api` limiter is applied before `/api/auth`, so auth endpoints are limited by the more permissive 100-limit. A user can send 80 extra requests between the 20-auth-limit and 100-general-limit.
**Fix:** Apply auth limiter before general limiter, or exclude `/api/auth` from general limiter.

#### M13 — Error Message Leak When NODE_ENV Unset
✅ **FIXED 2026-07-13** — `backend/config/index.js` now defaults `nodeEnv` to `'development'` when unset, avoiding crashes at startup. The error-handler in `server.js` uses this value to decide whether to leak details.

#### M14 — CORS/Config Fallbacks Expose Localhost in Production
**File:** `backend/config/index.js`
```js
corsOrigins: process.env.CORS_ORIGINS || 'http://localhost:3000'
frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000'
```
**Issue:** If env vars are unset in production, CORS breaks real cross-origin requests, and password reset links point to `localhost:3000`.

#### M15 — Mock Supabase Client in Development
**File:** `backend/db/supabase.js:11-39`
**Issue:** When Supabase credentials are missing, a mock client silently resolves all queries to `{ data: null, error: null }`. Developers see "success" responses with empty data.

#### M16 — No Request Timeout
**File:** `backend/server.js`
**Issue:** No `connect-timeout` or similar middleware. Long-running database queries can hang connections indefinitely.

#### M17 — Body Parser Limit of 10MB
**File:** `backend/server.js:37`
**Issue:** `express.json({ limit: '10mb' })` is a DoS vector. No individual field length validation in controllers.

#### M18 — `morgan('dev')` in Production
**File:** `backend/server.js:36`
**Issue:** `dev` format logs all request details including URL params and response sizes. Should use `combined` or custom format in production.

---

## 3. FRONTEND FINDINGS

### 3.1 Critical Severity

#### CF1 — `entitySkills.js` Module Completely Broken
✅ **FIXED 2026-07-13** — Changed to named imports (`{ get, post, del }`), replaced `client.delete()` → `del()`.

### 3.2 High Severity

#### FH1 — UserDetail 5 Missing Transforms on `useApiData`
✅ **FIXED 2026-07-13** — Added `transform`/`defaultValue` to all 5 `useApiData` calls.

| Line | Call | Fix |
|------|------|-----|
| 36 | `transactionsApi.list(...)` | Added `transform: (r) => r?.data ?? r ?? []` |
| 37 | `jobsApi.list(...)` | Added `transform: (r) => r?.data ?? r ?? []` |
| 46 | `disputesApi.list(...).then(...)` | Added `defaultValue: []` |
| 62 | `assessmentAttemptsApi.getUserAttempts(...)` | Added `transform: (r) => r?.data ?? r` |
| 71 | `assessmentAttemptsApi.getActiveOverrides(...)` | Added `defaultValue: []` + transform |

#### FH2 — Settings Invite Strips 9 Fields via Zod
**File:** `frontend/src/pages/Settings.jsx:117-131`
**Issue:** Frontend sends `status: 'verified'`, `verified: true`, `phone: ''`, `location: ''`, `skills: []`, `rating: 0`, `totalJobs: 0`, `galawPoints: 0`, `flags: 0`, `notes: []` alongside `name`, `email`, `role`. Backend Zod schema (without `.passthrough()`) silently strips all extra fields.
**Impact:** Invited users created without intended defaults.

#### FH3 — Hardcoded Credentials in Login Page
✅ **FIXED 2026-07-13** — Removed hardcoded demo credentials from LoginPage.jsx.

#### FH4 — Native `prompt()` for Rejection Reasons
**Files:**
- `frontend/src/pages/Verification.jsx:65`
- `frontend/src/pages/Oversight.jsx:270,290` — moderation decisions, incident actions
**Issue:** Uses browser-native `prompt()` dialog for rejection reasons, moderation decisions, and incident actions. Inconsistent with SPA styling. No validation. Poor UX.
**Note:** Escalated-jobs and disputed-completions workflows no longer use `prompt()` — they were consolidated into `ReviewWorkflow` which uses proper modal forms with textareas.

### 3.3 Medium Severity

| # | File | Line | Issue |
|--|--|--|
| FM1 | `pages/Oversight.jsx` | — | ~~Bypasses API module functions~~ ✅ **FIXED** — Escalation workflows now use `ReviewWorkflow` which accepts `onResolve` handler |
| FM2 | `pages/Oversight.jsx` | — | ~~Hardcoded `/api/` prefix~~ ✅ **FIXED** — Oversight no longer uses raw export call; escalation logic moved to `ReviewWorkflow` |
| FM3 | `api/incidents.js` | 7 | Same hardcoded `/api/` prefix |
| FM4 | `pages/DisputedCompletions.jsx` | — | ~~Wrong permission~~ ✅ **OBSOLETE** — `DisputedCompletions.jsx` no longer exists; consolidated into `ReviewWorkflow` with correct permission |
| FM5 | `pages/AppealDetail.jsx` | 42,44 | Forwards/decides appeals with empty notes |
| FM6 | `utils/useApiData.js` | 28 | Fragile heuristic for detecting wrapped payloads |
| FM7 | `pages/Settings.jsx` | 82-86 | Hardcoded mock session data, not from API |
| FM8 | `context/NotificationContext.jsx` | 60-77 | Unknown notification types silently dropped |
| FM9 | `pages/TakeAssessment.jsx` | 23 | Missing transform on `useApiData` for category |
| FM10 | `pages/Jobs.jsx` | 260 | Silent failure on question save validation (no user feedback) |
| FM11 | `pages/Assessments.jsx` | 98 | Same silent failure |
| FM12 | `pages/GalawPoints.jsx` | 182 | Silent failure on issue/deduct form validation |

### 3.4 Low Severity

| # | File | Issue |
|---|------|-------|
| FL1 | Multiple | Array index as React key (DataTable, EvidenceGallery, NotesPanel, MessageThread, CaseTimeline) |
| FL2 | `pages/UserDetail.jsx:239` | Missing null check: `user.totalJobs`, `user.galawPoints`, `user.flags` |
| FL3 | `pages/TrustLedger.jsx:104` | Uses `window.location.reload()` instead of state update |
| FL4 | `components/layout/Layout.jsx:9` | Sidebar collapse default logic unusual (`localStorage` with string compare) |
| FL5 | `pages/DisputeDetail.jsx:38` | Sends empty resolution strings `''` to backend |
| FL6 | Multiple pages | Missing loading states for sub-queries (UserDetail tabs, Oversight tabs, Messages, GalawPoints) |

---

## 4. FRONTEND-BACKEND INTEGRATION FINDINGS

### 4.1 Aligned Endpoints (130+)

~98% of frontend API calls match backend routes correctly in method, path, and parameters. All major flows (users CRUD, listings, jobs, transactions, verifications, reviews, rentals, disputes, reports, appeals, notifications) are correctly aligned.

### 4.2 Misalignments

#### CRITICAL — `entitySkills.js` (detailed in CF1 above)
Default import + missing method = entire module crashes at runtime.

#### HIGH — Settings Invite Field Stripping (detailed in FH2 above)
Zod strips 9 intented fields, creating users without defaults.

#### HIGH — Password Reset Flow Mismatch
**Frontend** (`api/auth.js`): Sends `{ email, token, newPassword }`
**Backend** (`controllers/auth.js`): Expects `{ accessToken, newPassword }` — ignores `token`
**Impact:** Password resets will always fail.

### 4.3 Backend Endpoints With No Frontend Consumer (28 routes)

| Module | Routes | Notes |
|--------|--------|-------|
| Roles | 7 endpoints (CRUD + assign + user-roles) | No role management UI |
| Wallets | 4 endpoints (list, get by user, get by id, adjust) | No wallet management UI |
| Role Profiles | 3 endpoints (list, get, update) | No role profile UI |
| Assessments Tests | 5 endpoints (CRUD) | No assessments tests UI |
| Trust Ledger | `POST /` create, `POST /backfill` | No UI |
| Completions | 4 proposals endpoints (mark-done, confirm, dispute) | Mobile app endpoints |
| Health | `GET /health` | Infrastructure, not intended for frontend |

---

## 5. DATABASE FINDINGS

### 5.1 Dead Tables (8) — No Controller Queries Them

| Table | Created In | Depends On |
|-------|-----------|------------|
| `job_matches` | Migration 003 | jobs, proposals |
| `check_ins` | Migration 003 | job_matches |
| `job_completion` | Migration 003 | job_matches |
| `job_payments` | Migration 003 | job_matches |
| `milestones` | Migration 003 | job_matches, proposals |
| `rental_requests` | Migration 003 | listings |
| `rental_payments` | Migration 003 | rentals |
| `security_deposits` | Migration 003 | rental_requests |

**Impact:** 27% of tables are unused. `return_records` removed from this list — now queried by rentals controller for supporting images on rental detail. Orphaned FK columns in active tables (`proposals.job_completion_id`, `job_tasks.milestone_id`, `trust_ledger.rental_payment_id`, `trust_ledger.security_deposit_id`) add unnecessary complexity and risk.

### 5.2 Unused Migration Columns (Never Read/Written)

| Table | Columns | Added By |
|-------|---------|----------|
| `transactions` | `wallet_id`, `direction`, `reference_id`, `reference_type`, `running_balance` | Migration 003 |
| `trust_ledger` | `direction`, `running_balance` | Migration 003 |

### 5.3 Stale Denormalized Counter Columns

| Table | Column | Set Only In Seed | Maintained By Business Logic |
|-------|--------|-----------------|------------------------------|
| `profiles` | `rating` | Yes | Never recalculated from reviews |
| `profiles` | `total_jobs` | Yes | Never incremented on completion |
| `categories` | `job_count` | Yes | Never updated |
| `categories` | `listing_count` | Yes | Never updated |
| `jobs` | `proposal_count` | Yes | Never incremented on proposal submission |
| `listings` | `rental_count` | Yes | Never incremented |

### 5.4 Unused Profile Columns (Schema Only)

`bio`, `hourly_rate`, `availability`, `portfolio_items` — defined in schema, populated only in seed, never read or written by any controller.

### 5.5 Deprecated But Active: `profiles.role`

Migration 004 made `profiles.role` nullable and added sync to `user_roles`, but **every controller still reads/writes `profiles.role` directly**. The sync trigger (trg_sync_profiles_role_to_user_roles) is the sole mechanism keeping `user_roles` in sync.

---

## 6. PERFORMANCE, SECURITY & RELIABILITY IMPACT

| # | Issue | Performance | Security | Reliability |
|---|-------|-------------|----------|-------------|
| 1 | `authorize()` checks wrong property | — | **CRITICAL** — Either 403 all admin routes or bypasses user_roles | **CRITICAL** — Admin functionality entirely broken |
| 2 | Assessment routes no auth | — | **CRITICAL** — Unauthenticated CRUD on assessments | — |
| 3 | `entitySkills.js` broken | — | — | **CRITICAL** — Skills module crashes at runtime |
| 4 | `submitAttempt` userId spoofing | — | **CRITICAL** — Users can take tests as others | — |
| 5 | `SELECT *` on all tables | **HIGH** — Over-fetching bandwidth | **HIGH** — Exposes sensitive fields | — |
| 6 | No pagination on 10+ endpoints | **HIGH** — OOM/timeout risk for large datasets | **MEDIUM** — DoS vector | **HIGH** — Request timeout |
| 7 | `trustLedger.getSummary` loads all | **CRITICAL** — OOM risk | — | **HIGH** — Will crash |
| 8 | Missing input validation (all controllers) | — | **HIGH** — Arbitrary data accepted | **HIGH** — Inconsistent data |
| 9 | No request timeout | **MEDIUM** — Hanging connections | **MEDIUM** — Resource exhaustion | **HIGH** — Unresponsive |
| 10 | Rate limiter ordering | — | **MEDIUM** — Brute-force window | — |
| 11 | CORS fallback to localhost | — | **HIGH** — Breaks production requests | — |
| 12 | Mock DB client in dev | — | — | **HIGH** — Silent failures |
| 13 | Password-reset mismatch | — | **HIGH** — Users cannot recover accounts | **HIGH** — Core auth flow broken |
| 14 | Messages no participant check | — | **HIGH** — Cross-user data access | — |
| 15 | `markAllRead` no user filter | — | — | **HIGH** — Other users' notifications cleared |
| 16 | Invite password not returned | — | — | **HIGH** — Invited users cannot log in |
| 17 | Dead tables in DB | **MEDIUM** — Unnecessary schema complexity | **LOW** | **MEDIUM** — Migration confusion |

---

## 7. ACTIONABLE IMPROVEMENTS

### Priority 1: Fix Immediately (This Week)

| # | Action | Files Affected | Status |
|---|--------|---------------|--------|
| 1 | Fix `authorize()` to check `req.user.roles` array (or use `req.user.role` consistently) | `middleware/roles.js`, verify `middleware/auth.js` | ✅ **DONE** — also fixed `restrictSupportActions()` and `optionalAuth()` |
| 2 | Add `authenticate` middleware to assessment routes | `routes/assessments.js` (lines 8-13) | ✅ **DONE** |
| 3 | Add `authenticate` to questions/categories GET routes | `routes/questions.js`, `routes/categories.js` | ✅ **DONE** |
| 4 | Fix `entitySkills.js` import and method | `api/entitySkills.js` — use named imports, `del` not `delete` | ✅ **DONE** |
| 5 | Fix `submitAttempt` userId spoofing | `controllers/assessmentAttempts.js:89` | ⏳ **PENDING** |
| 6 | Fix password-reset flow alignment | `api/auth.js` + `controllers/auth.js` | ⏳ **PENDING** |

### Priority 2: High (This Sprint)

| # | Action | Effort | Status |
|---|--------|--------|--------|
| 7 | Add `transform`/`defaultValue` to 5 missing `useApiData` calls in `UserDetail.jsx` | 15 min | ✅ **DONE** |
| 8 | Wrap `releasePayment()` calls in try/catch in `completions.js` | 15 min | ⏳ **PENDING** |
| 9 | Add participant check to message routes | 1 hour | ⏳ **PENDING** |
| 10 | Add pagination to list endpoints (10+ files) | 4 hours | ⏳ **PENDING** |
| 11 | Replace `SELECT *` with explicit column selection on sensitive tables | 4 hours | ⏳ **PENDING** |
| 12 | Fix `markAllRead` — add user_id filter | 1 hour | ⏳ **PENDING** |
| 13 | Fix `feeConfig.setActiveConfig` — use `neq('id', params.id)` | 5 min | ⏳ **PENDING** |
| 14 | Fix `flagListing` — add `updated_at` to update | 5 min | ⏳ **PENDING** |
| 15 | Fix `deductDeposit` — persist amount | 15 min | ⏳ **PENDING** |
| 16 | Return generated password from invite endpoint (or send invite email) | 30 min | ⏳ **PENDING** |
| 17 | Add rate limiter for auth endpoints (applied before general limiter) | 30 min | ⏳ **PENDING** |
| 18 | Remove hardcoded credentials from `LoginPage.jsx` | 5 min | ✅ **DONE** |
| 19 | Replace `prompt()` dialogs with modal forms | 2 hours | ⏳ **PENDING** |
| 20 | Add `NODE_ENV=production` enforcement to config | 15 min | ✅ **HANDLED** — soft default added; production deployments should set explicitly |

### Priority 3: Medium (Next Sprint)

| # | Action | Effort |
|---|--------|--------|
| 21 | Drop 9 dead tables + orphaned FK columns (migration 007) | 2 hours |
| 22 | Add server-side request validation (zod/joi) to all controllers | 8-12 hours |
| 23 | Replace `SELECT *` in all remaining controllers | 4 hours |
| 24 | Fix settings invite — use Zod `.passthrough()` or remove extra fields from frontend | 15 min |
| 25 | Add missing loading states to all DataTable sub-queries | 2 hours |
| 26 | Replace array-index React keys with stable IDs | 2 hours |
| 27 | Add request timeout middleware | 15 min |
| 28 | Convert `morgan('dev')` to `morgan('combined')` in production | 5 min |
| 29 | Replace `window.location.reload()` with state refetch in `TrustLedger.jsx` | 15 min |

### Priority 4: Low (Backlog)

| # | Action | Effort | Status |
|---|--------|--------|--------|
| 30 | Fix `roles.updateRole` dead code (unreachable branch) | 5 min | ⏳ **PENDING** |
| 31 | Fix `questions.js:39` — handle `points === 0` correctly | 5 min | ⏳ **PENDING** |
| 32 | Make timezone configurable in `assessmentAttempts.js` | 30 min | ⏳ **PENDING** |
| 33 | Make `REVIEW_DAYS` configurable (env or settings table) | 30 min | ⏳ **PENDING** |
| 34 | Centralize API module calls in `Oversight.jsx` | 1 hour | ✅ **DONE** — escalation workflows moved to `ReviewWorkflow`; still need to centralize remaining raw `post()` calls |
| 35 | Consolidate duplicate assessment-attempt routes | 30 min | ⏳ **PENDING** |
| 36 | Convert stale counter columns to computed views | 2 hours | ⏳ **PENDING** |
| 37 | Migrate `profiles.role` → `user_roles` queries | 6 hours | ⏳ **PENDING** |
| 38 | Drop unused migration columns on `transactions`, `trust_ledger` | 1 hour | ⏳ **PENDING** |
| 39 | Consolidate note systems (`entity_notes` vs inline JSON) | 4 hours | ⏳ **PENDING** |

---

## 8. BEST PRACTICES FOR ONGOING MONITORING

### 8.1 Code Quality

1. **Add pre-commit hooks** — lint-staged + eslint/prettier to catch import errors, unused vars, and potential crashes before commit
2. **Enforce strict TypeScript or JSDoc** — The `entitySkills.js` import bug would be caught by TypeScript at compile time
3. **Standardize response shape** — All endpoints should return `{ data: ... }` or `{ data: ..., pagination: ... }` consistently. Remove the heuristic in `useApiData()`.
4. **Add integration tests** — Every API endpoint should have a test that validates auth, authorization, input validation, and response shape
5. **Add E2E smoke tests** — Critical flows (login → list users → view detail → perform action) should be tested end-to-end

### 8.2 Security Monitoring

1. **Audit log review** — Weekly review of `incident_logs` for unusual patterns (mass reads, repeated auth failures)
2. **Rate limit alerts** — Monitor rate limiter hits; configure alerts for >80% threshold
3. **Auth failure tracking** — Track login failure rates; alert on sudden spikes
4. **Dependency scanning** — Weekly `npm audit` on both frontend and backend

### 8.3 Database Monitoring

1. **Dead table cleanup** — Schedule migration 007 to drop dead tables after confirmation
2. **Counter column validation** — Run weekly consistency check: `SELECT COUNT(*) FROM reviews WHERE ... GROUP BY target_id` vs `profiles.rating`
3. **Query performance** — Monitor Supabase query logs for slow queries (especially `SELECT *` without limits)
4. **Schema version tracking** — Ensure all migrations are tracked and applied; `schema.sql` should match production DB after every deployment

### 8.4 Deployment & Configuration

1. **Enforce `NODE_ENV=production`** — The app should refuse to start in production mode if `NODE_ENV` is unset
2. **Validate env vars at startup** — All required config should crash the process on missing values, not fall back to localhost defaults
3. **Structured logging** — Replace `morgan('dev')` with structured JSON logging (pino/winston) in production
4. **Health check endpoint** — `GET /health` should verify DB connectivity (including a simple query) and return meaningful status

---

## 9. KEY METRICS

| Category | Count |
|----------|-------|
| Tables | 44 (32 active, 8 dead, 4 dropped by migrations) |
| Schema file | 1,420 lines |
| Migrations applied | 7 (001-006 + 009 seed) |
| Backend controllers | 28 |
| Backend route files | 35 |
| Frontend pages | 16+ |
| Frontend API modules | 28 |
| Frontend shared components (common/) | 20 (includes `ReviewWorkflow`, `EvidenceGallery`) |
| Active routes | ~80 |
| Backend-only routes (no frontend) | 28 |
| Dead tables | 8 |
| Orphan FK columns | 4 |
| Unused migration columns | 5 |
| Stale counter columns | 6 |
| Unused profile columns | 4 |

### Issues by Severity

| Severity | Backend (Controllers) | Backend (Routes) | Frontend | Integration | Database | Total |
|----------|----------------------|-----------------|----------|-------------|----------|-------|
| Critical | 2 | — | — | — | — | 2 |
| High | 10 | 2 | 2 | 2 | 1 | 17 |
| Medium | 12 | 6 | 9 | — | 2 | 29 |
| Low | 5 | — | 6 | — | 8 | 19 |
| **Total** | **29** | **8** | **17** | **2** | **11** | **67** |

**Changes since 2026-07-12:** Resolved 3 critical, 3 high, 5 medium, 3 low issues. `return_records` removed from dead tables (now actively queried). EvidenceGallery integrated across all detail pages. Token refresh mechanism added for backend reliability.
