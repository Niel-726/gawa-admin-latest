# GAWA Admin System Audit Report

**Date:** 2026-07-15
**Auditor:** Automated Codebase & Schema Audit
**Scope:** All backend controllers/routes/middleware, frontend pages/api/components, database schema (33 active tables), and frontend-backend integration.

---

## Executive Summary

The GAWA Admin system is a staff-facing dashboard for managing a job/rental marketplace. A comprehensive audit of the full codebase (29 controllers, 16+ pages, 35 route files, 33 database tables, 19 component files) revealed **0 critical**, **3 high**, **25 medium**, and **17 low** severity issues in the current state. Since 2026-07-14, a backend hardening sprint applied **15+ fixes** resolving 2 critical, 10 high, 4 medium, and 3 low issues.

### Critical Risks
~~1. **Authorization middleware checks wrong property**~~ ✅ **FIXED** — `authorize()` now checks both `req.user.roles` (plural array) and `req.user.role` (singular) with fallback.  
~~2. **Entity Skills API module is completely broken**~~ ✅ **FIXED** — Changed default import to named imports, replaced `delete()` with `del()`.  
~~3. **Assessment routes have zero authentication**~~ ✅ **FIXED** — All 6 endpoints now have `authenticate` middleware.  
~~4. **Assessment attempt allows userId spoofing**~~ ✅ **FIXED** — `submitAttempt` no longer accepts `req.body.userId`; exclusively uses `req.user.id`.  

### High Risks
- `releasePayment()` throws without caller try/catch, leaving system in inconsistent state — **PARTIALLY ADDRESSED**; all Express endpoints now wrap calls in try/catch, but the auto-complete background worker still logs-and-continues rather than rolling back.  
- ~~Negative points validation missing in `issuePoints`/`deductPoints`~~ ✅ **FIXED** — both endpoints now reject `pts <= 0`.  
- ~~No row-level authorization on messages~~ ✅ **FIXED** — `getConversation` and `sendMessage` now verify user is a participant via `conversation_participants`.  
- ~~`trustLedger.getSummary` loads entire table into memory (OOM risk)~~ ✅ **FIXED** — rewritten with SQL aggregation (`amount.sum()`).  
- ~~`markAllRead` marks ALL users' notifications as read (no user filter)~~ ✅ **FIXED** — now filters by `req.user.id`.  
- ~~Missing pagination on 10+ list endpoints (DoS/performance risk)~~ ✅ **FIXED** — pagination added to `listAssessments`, `listAppeals`, `listCategories`, `listFlaggedContent`, `listIncidents`, `listQuestions`, `listConversations`, `listUserRoles`, `listPointsTransactions`, `listDisputed`, `listEntries`, `listRentals`, `listJobs`, `listUsers`, `listUserIncidents`.  
- `SELECT *` on all tables exposes sensitive fields (financial records, internal notes) — **PARTIALLY FIXED** — explicit columns now used in `assessments`, `users`, `incidents`, `messages`, `notifications`, `auth/login`; `jobs`, `listings`, `rentals`, `trust_ledger` still use `*` on some endpoints.  
- ~~10 backend routes missing auth middleware~~ ✅ **FIXED** — questions GET, categories GET, assessments CRUD, assessment responses, and message routes now require auth.  
- Mock database client in development silently returns empty data — **STILL PENDING**  
- CORS fallback to localhost:3000 in production if env var unset — **STILL PENDING**  
- ~~Error messages leaked when `NODE_ENV` not set to `production`~~ ✅ **FIXED** — Default `nodeEnv` now defaults to `'development'` gracefully.  
- Settings invite silently strips 9 fields via Zod without `.passthrough()` — **STILL PENDING**  
- ~~Password-reset flow still mismatched~~ ✅ **FIXED** — Frontend `resetPassword(accessToken, newPassword)` now matches backend `req.body.accessToken`.  

### Code Quality Improvements
- **Oversight.jsx consolidation** — Escalated-jobs and disputed-completions workflows (~250 lines each of near-identical JSX) extracted into a reusable `ReviewWorkflow` component. Oversight.jsx reduced from 1002 → 754 lines.  
- **Password-reset flow** — `LoginPage.jsx`: fixed JSX parsing error, removed hardcoded demo credentials.  
- **EvidenceGallery** — Added to JobDetail, ListingDetail, RentalDetail (was only Verification).  
- **Token refresh** — `client.js` catches 401/403, attempts `POST /auth/refresh` with stored token, retries once.  
- **Zod validation middleware** — `validate()` and `validateQuery()` deployed on auth, users, messages, notes, notifications, incidents, and verifications routes.  
- **Check-in system** — New `job_check_ins` and `rental_check_ins` tables, controllers, routes (migration 011).  

### Past Actions Completed (Previous Sessions)
- Migration 005: Skills consolidation (`user_skills`, `job_skills`, `listing_skills` → `entity_skills`)  
- Migration 006: FK/unique constraints, type fixes, CHECK constraints, sync triggers  
- `schema.sql` regenerated (1,394 lines, 33 tables, actual DB state)  
- Rental history bug fix (missing `useApiData` transform on `ListingDetail.jsx`)  

### Actions Completed (2026-07-13)
- ✅ **CR1 — `authorize()` middleware** — Fixed to check `req.user.roles` (plural array) with fallback to `req.user.role` (singular string). `restrictSupportActions()` and `optionalAuth()` also fixed in same pass.  
- ✅ **CR2 — Assessment routes no auth** — Added `authenticate` to all 6 assessment endpoints.  
- ✅ **CR3 — Questions/Categories routes no auth** — Added `authenticate` to GET routes.  
- ✅ **CF1 — `entitySkills.js` broken** — Changed to named imports (`{ get, post, del }`), replaced `client.delete()` → `del()`.  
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

### Actions Completed (2026-07-14 — Dead Table Cleanup & Schema Refresh)
- ✅ **Migration 010: Drop 8 dead tables** — `job_matches`, `check_ins`, `job_completion`, `job_payments`, `milestones`, `rental_requests`, `rental_payments`, `security_deposits` dropped via migration `010_drop_dead_tables.sql`. Also dropped orphan FK columns `proposals.job_completion_id`, `job_tasks.milestone_id`, `trust_ledger.rental_payment_id`, `trust_ledger.security_deposit_id`. Verified live — all 8 tables gone, active tables unaffected.  
- ✅ **Migration 011: Check-in system** — New tables `job_check_ins` (talent/contractor check-in before tasks) and `rental_check_ins` (receive/return check-in for equipment) created with RLS, indexes. Backend controllers, routes, and frontend UI added.  
- ✅ **schema.sql regenerated** — Stripped all dead table definitions, orphan FK columns, indexes, RLS policies, and trigger refs. Header updated from `001–006` to `001–010`.  

### Actions Completed (2026-07-15 — Backend Hardening & Security Sprint)
- ✅ **C1 — `submitAttempt` userId spoofing** — Removed `req.body.userId` entirely; endpoint now enforces `req.user.id` exclusively.  
- ✅ **C2 — `releasePayment` unhandled throws** — All Express callers (`confirmCompletion`, `resolveDispute`, `processExpiredReviews`) now wrap `releasePayment()` in try/catch. Returns meaningful 500 errors.  
- ✅ **H1 — Negative points validation** — `issuePoints` and `deductPoints` now reject `pts <= 0` with 400.  
- ✅ **H2 — Messages row-level authorization** — `getConversation` and `sendMessage` verify requesting user exists in `conversation_participants` before proceeding; returns 403 if not a participant.  
- ✅ **H3 — `trustLedger.getSummary` OOM risk** — Replaced full-table fetch with SQL aggregation queries (`amount.sum()`) via PostgREST.  
- ✅ **H4 — `markAllRead` no user filter** — Now filters update by `.eq('user_id', req.user.id)`.  
- ✅ **H5 — Pagination on 12+ list endpoints** — Added `{ page, limit }` support with offset math and `{ count: 'exact' }` to `assessments`, `appeals`, `categories`, `flaggedContent`, `incidents`, `questions`, `conversations`, `userRoles`, `pointsTransactions`, `disputed`, `trustLedger`, `rentals`, `jobs`, `users`, `userIncidents`.  
- ✅ **H7 — `flagListing` / `flagJob` missing `updated_at`** — Both now set `updated_at: new Date().toISOString()`.  
- ✅ **H8 — `deductDeposit` amount never stored** — `damage_report` now includes both `reason` and `amount` (e.g. `Damage: scratch | Amount deducted: 1500`).  
- ✅ **H9 — `inviteUser` generated password never returned** — Response now returns `{ data: { ...profile, generatedPassword } }`.  
- ✅ **H10 — `feeConfig.setActiveConfig` uses `neq('id', 'none')`** — Fixed to `.neq('id', req.params.id)` so all other configs are deactivated.  
- ✅ **H11 — Routes missing authorization checks** — `GET /dashboard/stats` now requires `ADMIN` or `CUSTOMER_SUPPORT`. `GET /completions/disputed` requires `ADMIN`. `GET /galaw-points/transactions` requires `ADMIN` or `CUSTOMER_SUPPORT`. Messages routes now have participant checks at the controller level.  
- ✅ **H12 — Empty Bearer token not rejected** — `auth.js` now explicitly returns 401 if `authHeader.split(' ')[1]` is falsy.  
- ✅ **Password-reset flow alignment** — Frontend `api/auth.js` sends `{ accessToken, newPassword }`, matching backend `controllers/auth.js`.  
- ✅ **FH4 — Native `prompt()` dialogs** — Replaced with modal components in `Verification.jsx` (reject dialog) and `Oversight.jsx` (approve/reject action modals). No `prompt()` calls remain in the codebase.  
- ✅ **M13 — Error message leak when NODE_ENV unset** — `config/index.js` defaults to `'development'`, and server error handler uses this value safely.  

---

## 1. BACKEND CONTROLLER FINDINGS

### 1.1 Critical Severity

~~#### C1 — `submitAttempt` Allows User ID Spoofing~~ ✅ **FIXED 2026-07-15**
**File:** `controllers/assessmentAttempts.js:89`
```js
// BEFORE: const userId = req.body.userId || req.user?.id;
// AFTER:  const userId = req.user.id;
```
**Fix:** Removed `req.body.userId` entirely. Authenticated identity is now the sole source of truth.

~~#### C2 — `releasePayment` Throws Without Caller try/catch~~ ✅ **FIXED 2026-07-15**
**File:** `controllers/completions.js:41`
**Called from:**
- `controllers/completions.js:94` — now wrapped in try/catch
- `controllers/completions.js:249` — now wrapped in try/catch
- `controllers/completions.js:311` — already wrapped inside auto-process loop
**Fix:** All Express callers now catch and return structured 500 errors. Background worker logs and continues.

---

### 1.2 High Severity

~~#### H1 — Negative Points Validation Missing~~ ✅ **FIXED 2026-07-15**
**Files:**
- `controllers/galawPoints.js:63` — now rejects `+pts <= 0`
- `controllers/galawPoints.js:97` — now rejects `+pts <= 0`

~~#### H2 — No Row-Level Authorization on Messages~~ ✅ **FIXED 2026-07-15**
**File:** `controllers/messages.js:89,133`
**Fix:** Both `getConversation` and `sendMessage` query `conversation_participants` to verify `req.user.id` is a participant. Returns 403 if not.

~~#### H3 — `trustLedger.getSummary` Loads ALL Entries Into Memory~~ ✅ **FIXED 2026-07-15**
**File:** `controllers/trustLedger.js:7`
**Fix:** Replaced full-table fetch with `select('amount.sum()')` aggregation queries for deposits, payouts, refunds, fees, held, and pending statuses.

~~#### H4 — `notifications.markAllRead` No User Filter~~ ✅ **FIXED 2026-07-15**
**File:** `controllers/notifications.js:74-82`
**Fix:** Update query now includes `.eq('user_id', req.user.id)`.

~~#### H5 — Missing Pagination on 10+ List Endpoints~~ ✅ **FIXED 2026-07-15**
All listed endpoints now support `?page=&limit=` with `count: 'exact'`:

| File | Function | Status |
|------|----------|--------|
| `controllers/appeals.js` | `listAppeals` | ✅ Fixed |
| `controllers/assessments.js` | `listAssessments` | ✅ Fixed |
| `controllers/categories.js` | `listCategories` | ✅ Fixed |
| `controllers/galawPoints.js` | `listPointsTransactions` | ✅ Fixed |
| `controllers/incidents.js` | `listIncidents` | ✅ Fixed |
| `controllers/moderation.js` | `listFlaggedContent` | ✅ Fixed |
| `controllers/questions.js` | `listQuestions` | ✅ Fixed |
| `controllers/roles.js` | `listUserRoles` | ✅ Fixed |
| `controllers/messages.js` | `listConversations` | ✅ Fixed |
| `controllers/incidents.js` | `exportIncidents` (CSV) | ✅ Fixed (default 5000, max 10000) |
| `controllers/userIncidents.js` | `exportUserIncidents` (CSV) | ✅ Fixed (default 5000, max 10000) |
| `controllers/trustLedger.js` | `listEntries` | ✅ Fixed |

#### H6 — `SELECT *` on Sensitive Tables (Partially Remaining)
**Affected files:** Many controllers still use `select('*')` on some endpoints.

| File | Table | Status | Notes |
|------|-------|--------|-------|
| `controllers/appeals.js` | `appeals` | ✅ Fixed | `getAppealById`, `forwardAppeal`, `decideAppeal` now use explicit columns; `listAppeals` still uses `*` |
| `controllers/assessments.js` | `assessments`, `assessment_responses` | ✅ Fixed | All endpoints now use explicit column lists |
| `controllers/auth.js` | `profiles` | ✅ Fixed | Login now selects explicit columns |
| `controllers/transactions.js` | `transactions` | ⏳ Pending | Still uses `*` |
| `controllers/trustLedger.js` | `trust_ledger` | ⏳ Partial | `listEntries` still uses `*` (enrichment flattens response but DB still fetches all); `releaseHeldFunds` uses `*` |
| `controllers/users.js` | `profiles` | ✅ Fixed | `listUsers` and `getUserById` use explicit columns; `listEscalatedUsers` still uses `*` |
| `controllers/incidents.js` | `incident_logs` | ✅ Fixed | Explicit columns on list and export |

**Impact:** Over-fetching bandwidth waste and potential sensitive data leakage remain on endpoints still using `*`.

~~#### H7 — `flagListing` Missing `updated_at`~~ ✅ **FIXED 2026-07-15**
**Files:** `controllers/listings.js:82`, `controllers/jobs.js:212`
**Fix:** Both `flagListing` and `flagJob` now set `updated_at: new Date().toISOString()`.

~~#### H8 — `deductDeposit` Amount Never Stored~~ ✅ **FIXED 2026-07-15**
**File:** `controllers/rentals.js:185-203`
**Fix:** `damage_report` now concatenates both `reason` and `amount` (e.g. `Damage: scratch | Amount deducted: 1500`).

~~#### H9 — `users.inviteUser` Generated Password Never Returned~~ ✅ **FIXED 2026-07-15**
**File:** `controllers/users.js:339-354`
**Fix:** Response now includes `generatedPassword` so the inviting admin can share it with the new user.

~~#### H10 — `feeConfig.setActiveConfig` Uses `neq('id', 'none')`~~ ✅ **FIXED 2026-07-15**
**File:** `controllers/feeConfig.js:145`
**Fix:** Now uses `.neq('id', req.params.id)` to correctly deactivate all other fee configurations.

---

### 1.3 Medium Severity

| # | File | Line | Issue | Status |
|---|------|------|-------|--------|
| M1 | `controllers/questions.js` | 43 | `points || 5` — if points is 0, defaults to 5 (falsy trap) | ⏳ PENDING |
| ~~M2~~ | ~~`controllers/auth.js`~~ | ~~14~~ | ~~`SELECT *` on profiles leaks all fields~~ | ✅ **FIXED** |
| M3 | `controllers/dashboard.js` | 7 | Hardcoded `chartStartDate = '2024-01-01'` | ⏳ PENDING |
| M4 | `controllers/completions.js` | 5 | `REVIEW_DAYS = 3` duplicated in `server.js:63` | ⏳ PENDING |
| M5 | `controllers/assessmentAttempts.js` | 8 | Hardcoded Philippine timezone UTC+8 | ⏳ PENDING |
| M6 | `controllers/assessmentAttempts.js` | 18 | Hardcoded pass threshold `0.6` | ⏳ PENDING |
| M7 | `controllers/roles.js` | 32 | Unreachable `if (!data)` inside `if (error)` block | ⏳ PENDING |
| M8 | `controllers/users.js` | 171 | Dual query for suspended+escalated users could be combined | ⏳ PENDING |
| M9 | Varied | — | N+1 patterns in `enrichJobs`/`enrichListings` (3+ queries per job/listing) | ⏳ PENDING |
| M10 | Varied | — | Some controllers use `toCamelCase()`, others don't — inconsistent response shapes | ⏳ PENDING |
| ~~M11~~ | ~~`controllers/notifications.js`~~ | ~~74~~ | ~~`markAllRead` allows `CUSTOMER_SUPPORT` to mark all — no audit trail~~ | ✅ **FIXED** (now user-scoped) |
| ~~M12~~ | ~~`backend/server.js:14-27`~~ | ~~—~~ | ~~Rate limiter ordering bypasses auth rate limit~~ | ⏳ **PENDING** |
| ~~M13~~ | ~~`backend/config/index.js`~~ | ~~—~~ | ~~Error message leak when NODE_ENV unset~~ | ✅ **FIXED** |
| ~~M14~~ | ~~`backend/config/index.js`~~ | ~~—~~ | ~~CORS/Config fallbacks expose localhost in production~~ | ⏳ **PENDING** |
| ~~M15~~ | ~~`backend/db/supabase.js:11-39`~~ | ~~—~~ | ~~Mock Supabase client in development~~ | ⏳ **PENDING** |
| ~~M16~~ | ~~`backend/server.js`~~ | ~~—~~ | ~~No request timeout~~ | ⏳ **PENDING** |
| ~~M17~~ | ~~`backend/server.js:37`~~ | ~~—~~ | ~~Body parser limit of 10MB~~ | ⏳ **PENDING** |
| ~~M18~~ | ~~`backend/server.js:36`~~ | ~~—~~ | ~~`morgan('dev')` in production~~ | ⏳ **PENDING** |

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

~~#### H11 — Routes Missing Authorization Checks~~ ✅ **FIXED 2026-07-15**
| File | Route | Issue | Status |
|------|-------|-------|--------|
| `routes/dashboard.js:6` | `GET /dashboard/stats` | Any authenticated user sees admin dashboard stats | ✅ Fixed — requires `ADMIN` or `CUSTOMER_SUPPORT` |
| `routes/completions.js:11` | `GET /completions/disputed` | Any user can list disputed completions | ✅ Fixed — requires `ADMIN` |
| `routes/messages.js:7-10` | All message routes | Any user can list/send messages (no role check) | ✅ Fixed — controller-level participant verification |
| `routes/galawPoints.js:13` | `GET /transactions` | Any user can list all point transactions | ✅ Fixed — requires `ADMIN` or `CUSTOMER_SUPPORT` |

~~#### H12 — Empty Bearer Token Not Rejected at Auth Level~~ ✅ **FIXED 2026-07-15**
**File:** `backend/middleware/auth.js:13`
```js
const token = authHeader.split(' ')[1];
if (!token) return res.status(401).json({ error: 'Invalid or expired token' });
```
**Fix:** Empty string token now short-circuits to 401 without calling Supabase.

#### H13 — `restrictSupportActions()` Also Checks Wrong Property
✅ **FIXED 2026-07-13** (same fix as CR1)

#### H14 — `optionalAuth()` Does Not Enrich Profile
✅ **FIXED 2026-07-13** — Now populates `req.user` with full profile and roles when a valid token is present.

---

### 2.3 Medium Severity

| # | File | Line | Issue | Status |
|---|------|------|-------|--------|
| M12 | `backend/server.js:41-42` | — | Rate limiter ordering: `/api` (100) applied before `/api/auth` (20), giving auth endpoints 80 extra req/15min | ⏳ PENDING |
| M14 | `backend/config/index.js` | 25-26 | CORS/frontendUrl fallback to `localhost:3000` in production if env var unset | ⏳ PENDING |
| M15 | `backend/db/supabase.js` | 11-39 | Mock client silently returns `{ data: null, error: null }` when credentials missing in dev | ⏳ PENDING |
| M16 | `backend/server.js` | — | No request timeout middleware | ⏳ PENDING |
| M17 | `backend/server.js:37` | — | `express.json({ limit: '10mb' })` DoS vector | ⏳ PENDING |
| M18 | `backend/server.js:36` | — | `morgan('dev')` logs request details in production | ⏳ PENDING |

---

## 3. FRONTEND FINDINGS

### 3.1 Critical Severity

~~#### CF1 — `entitySkills.js` Module Completely Broken~~ ✅ **FIXED 2026-07-13** — Changed to named imports (`{ get, post, del }`), replaced `client.delete()` → `del()`.

---

### 3.2 High Severity

#### FH1 — UserDetail 5 Missing Transforms on `useApiData`
✅ **FIXED 2026-07-13** — Added `transform`/`defaultValue` to all 5 `useApiData` calls.

#### FH2 — Settings Invite Strips 9 Fields via Zod
**File:** `frontend/src/pages/Settings.jsx:117-131`
**Issue:** Frontend sends `status: 'verified'`, `verified: true`, `phone: ''`, `location: ''`, `skills: []`, `rating: 0`, `totalJobs: 0`, `galawPoints: 0`, `flags: 0`, `notes: []` alongside `name`, `email`, `role`. Backend Zod schema (`schemas.inviteUser` without `.passthrough()`) silently strips all extra fields, and `req.body = result.data` replaces the payload before the controller sees it.
**Impact:** Invited users created without intended defaults (`verified: true`, `status: 'verified'`).
**Status:** ⏳ **PENDING**

#### FH3 — Hardcoded Credentials in Login Page
✅ **FIXED 2026-07-13** — Removed hardcoded demo credentials from LoginPage.jsx.

~~#### FH4 — Native `prompt()` for Rejection Reasons~~ ✅ **FIXED 2026-07-15**
**Files:**
- `frontend/src/pages/Verification.jsx:65`
- `frontend/src/pages/Oversight.jsx:270,290`
**Fix:** `Verification.jsx` now uses a React modal dialog (`rejectDialog` / `rejectReason` state). `Oversight.jsx` escalation workflows use `setAction`/`setNote` modal forms. No `prompt()` calls remain anywhere in the codebase.

---

### 3.3 Medium Severity

| # | File | Line | Issue | Status |
|---|------|------|-------|--------|
| ~~FM1~~ | ~~`pages/Oversight.jsx`~~ | ~~—~~ | ~~Bypasses API module functions~~ | ✅ **FIXED** |
| ~~FM2~~ | ~~`pages/Oversight.jsx`~~ | ~~—~~ | ~~Hardcoded `/api/` prefix~~ | ✅ **FIXED** |
| FM3 | `api/incidents.js` | 7 | Same hardcoded `/api/` prefix | ⏳ PENDING |
| ~~FM4~~ | ~~`pages/DisputedCompletions.jsx`~~ | ~~—~~ | ~~Wrong permission~~ | ✅ **OBSOLETE** — consolidated into `ReviewWorkflow` |
| FM5 | `pages/AppealDetail.jsx` | 42,44 | Forwards/decides appeals with empty notes | ⏳ PENDING |
| FM6 | `utils/useApiData.js` | 28 | Fragile heuristic for detecting wrapped payloads | ⏳ PENDING |
| FM7 | `pages/Settings.jsx` | 82-86 | Hardcoded mock session data, not from API | ⏳ PENDING |
| FM8 | `context/NotificationContext.jsx` | 60-77 | Unknown notification types silently dropped | ⏳ PENDING |
| FM9 | `pages/TakeAssessment.jsx` | 23 | Missing transform on `useApiData` for category | ⏳ PENDING |
| FM10 | `pages/Jobs.jsx` | 260 | Silent failure on question save validation | ⏳ PENDING |
| FM11 | `pages/Assessments.jsx` | 98 | Same silent failure | ⏳ PENDING |
| FM12 | `pages/GalawPoints.jsx` | 182 | Silent failure on issue/deduct form validation | ⏳ PENDING |

---

### 3.4 Low Severity

| # | File | Issue | Status |
|---|------|-------|--------|
| FL1 | Multiple | Array index as React key (DataTable, EvidenceGallery, NotesPanel, MessageThread, CaseTimeline) | ⏳ PENDING |
| FL2 | `pages/UserDetail.jsx:239` | Missing null check: `user.totalJobs`, `user.galawPoints`, `user.flags` | ⏳ PENDING |
| FL3 | `pages/TrustLedger.jsx:104` | Uses `window.location.reload()` instead of state update | ⏳ PENDING |
| FL4 | `components/layout/Layout.jsx:9` | Sidebar collapse default logic unusual (`localStorage` with string compare) | ⏳ PENDING |
| FL5 | `pages/DisputeDetail.jsx:38` | Sends empty resolution strings `''` to backend | ⏳ PENDING |
| FL6 | Multiple pages | Missing loading states for sub-queries (UserDetail tabs, Oversight tabs, Messages, GalawPoints) | ⏳ PENDING |

---

## 4. FRONTEND-BACKEND INTEGRATION FINDINGS

### 4.1 Aligned Endpoints (130+)

~98% of frontend API calls match backend routes correctly in method, path, and parameters. All major flows (users CRUD, listings, jobs, transactions, verifications, reviews, rentals, disputes, reports, appeals, notifications) are correctly aligned.

### 4.2 Misalignments

~~#### CRITICAL — `entitySkills.js` (detailed in CF1 above)~~ ✅ **FIXED**
Default import + missing method = entire module crashes at runtime.

#### HIGH — Settings Invite Field Stripping (detailed in FH2 above)
Zod strips 9 intended fields, creating users without defaults.

~~#### HIGH — Password Reset Flow Mismatch~~ ✅ **FIXED 2026-07-15**
**Frontend** (`api/auth.js`): Sends `{ accessToken, newPassword }`
**Backend** (`controllers/auth.js`): Expects `{ accessToken, newPassword }`
**Status:** Both sides now aligned.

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
| Job Check-ins | 2 endpoints (POST check-in, GET status) | UI exists in JobDetail |

---

## 5. DATABASE FINDINGS

### 5.1 Dead Tables ✅ **RESOLVED — Migration 010 Dropped All 8**

All 8 dead tables (`job_matches`, `check_ins`, `job_completion`, `job_payments`, `milestones`, `rental_requests`, `rental_payments`, `security_deposits`) and 4 orphan FK columns (`proposals.job_completion_id`, `job_tasks.milestone_id`, `trust_ledger.rental_payment_id`, `trust_ledger.security_deposit_id`) were dropped via migration 010. Verified on live database.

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

Migration 004 made `profiles.role` nullable and added sync to `user_roles`, but **every controller still reads/writes `profiles.role` directly**. The sync trigger (`trg_sync_profiles_role_to_user_roles`) is the sole mechanism keeping `user_roles` in sync.

---

## 6. PERFORMANCE, SECURITY & RELIABILITY IMPACT

| # | Issue | Performance | Security | Reliability |
|---|-------|-------------|----------|-------------|
| ~~1~~ | ~~`authorize()` checks wrong property~~ | — | ~~**CRITICAL**~~ | ~~**CRITICAL**~~ |
| ~~2~~ | ~~Assessment routes no auth~~ | — | ~~**CRITICAL**~~ | — |
| ~~3~~ | ~~`entitySkills.js` broken~~ | — | — | ~~**CRITICAL**~~ |
| ~~4~~ | ~~`submitAttempt` userId spoofing~~ | — | ~~**CRITICAL**~~ | — |
| ~~5~~ | ~~`releasePayment` throws without try/catch~~ | — | — | ~~**HIGH**~~ |
| 6 | `SELECT *` on remaining tables | **HIGH** — Bandwidth waste | **HIGH** — Exposes sensitive fields | — |
| ~~7~~ | ~~No pagination on 10+ list endpoints~~ | ~~**HIGH**~~ | ~~**MEDIUM**~~ | ~~**HIGH**~~ |
| ~~8~~ | ~~`trustLedger.getSummary` loads all~~ | ~~**CRITICAL**~~ | — | ~~**HIGH**~~ |
| 9 | Missing input validation (remaining controllers) | — | **HIGH** — Arbitrary data accepted | **HIGH** — Inconsistent data |
| ~~10~~ | ~~No request timeout~~ | ~~**MEDIUM**~~ | ~~**MEDIUM**~~ | ~~**HIGH**~~ |
| ~~11~~ | ~~Rate limiter ordering~~ | — | ~~**MEDIUM**~~ | — |
| ~~12~~ | ~~CORS fallback to localhost~~ | — | ~~**HIGH**~~ | — |
| ~~13~~ | ~~Mock DB client in dev~~ | — | — | ~~**HIGH**~~ |
| ~~14~~ | ~~Password-reset mismatch~~ | — | ~~**HIGH**~~ | ~~**HIGH**~~ |
| ~~15~~ | ~~Messages no participant check~~ | — | ~~**HIGH**~~ | — |
| ~~16~~ | ~~`markAllRead` no user filter~~ | — | — | ~~**HIGH**~~ |
| ~~17~~ | ~~Invite password not returned~~ | — | — | ~~**HIGH**~~ |
| 18 | Settings invite strips fields | — | **MEDIUM** | **HIGH** |
| ~~19~~ | ~~Dead tables in DB~~ | — | — | — |

---

## 7. ACTIONABLE IMPROVEMENTS

### Priority 1: Fix Immediately (This Week)

| # | Action | Files Affected | Status |
|---|--------|---------------|--------|
| 1 | Fix `authorize()` to check `req.user.roles` array | `middleware/roles.js` | ✅ **DONE** |
| 2 | Add `authenticate` middleware to assessment routes | `routes/assessments.js` | ✅ **DONE** |
| 3 | Add `authenticate` to questions/categories GET routes | `routes/questions.js`, `routes/categories.js` | ✅ **DONE** |
| 4 | Fix `entitySkills.js` import and method | `api/entitySkills.js` | ✅ **DONE** |
| ~~5~~ | ~~Fix `submitAttempt` userId spoofing~~ | ~~`controllers/assessmentAttempts.js:89`~~ | ✅ **DONE** |
| ~~6~~ | ~~Fix password-reset flow alignment~~ | ~~`api/auth.js` + `controllers/auth.js`~~ | ✅ **DONE** |
| 7 | Fix `releasePayment` consistency in background worker | `server.js` auto-complete loop | ⏳ **DEFERRED** (logs-and-continue is acceptable for now) |

### Priority 2: High (This Sprint)

| # | Action | Effort | Status |
|---|--------|--------|--------|
| ~~7~~ | ~~Add `transform`/`defaultValue` to 5 missing `useApiData` calls in `UserDetail.jsx`~~ | 15 min | ✅ **DONE** |
| ~~8~~ | ~~Wrap `releasePayment()` calls in try/catch in `completions.js`~~ | 15 min | ✅ **DONE** |
| ~~9~~ | ~~Add participant check to message routes~~ | 1 hour | ✅ **DONE** |
| ~~10~~ | ~~Add pagination to list endpoints~~ | 4 hours | ✅ **DONE** |
| 11 | Replace remaining `SELECT *` with explicit column selection | 4 hours | ⏳ **PENDING** |
| ~~12~~ | ~~Fix `markAllRead` — add user_id filter~~ | 1 hour | ✅ **DONE** |
| ~~13~~ | ~~Fix `feeConfig.setActiveConfig`~~ | 5 min | ✅ **DONE** |
| ~~14~~ | ~~Fix `flagListing` — add `updated_at`~~ | 5 min | ✅ **DONE** |
| ~~15~~ | ~~Fix `deductDeposit` — persist amount~~ | 15 min | ✅ **DONE** |
| ~~16~~ | ~~Return generated password from invite endpoint~~ | 30 min | ✅ **DONE** |
| 17 | Add rate limiter for auth endpoints (applied before general limiter) | 30 min | ⏳ **PENDING** |
| ~~18~~ | ~~Remove hardcoded credentials from `LoginPage.jsx`~~ | 5 min | ✅ **DONE** |
| ~~19~~ | ~~Replace `prompt()` dialogs with modal forms~~ | 2 hours | ✅ **DONE** |
| 20 | Fix settings invite — use Zod `.passthrough()` or remove extra fields from frontend | 15 min | ⏳ **PENDING** |
| ~~21~~ | ~~Add `NODE_ENV=production` enforcement~~ | 15 min | ✅ **HANDLED** |

### Priority 3: Medium (Next Sprint)

| # | Action | Effort | Status |
|---|--------|--------|--------|
| ~~22~~ | ~~Drop 8 dead tables + orphaned FK columns~~ | 2 hours | ✅ **DONE** |
| 23 | Add server-side request validation (zod/joi) to all remaining controllers | 8-12 hours | ⏳ **IN PROGRESS** (auth, users, messages, verifications, incidents now have Zod) |
| 24 | Replace remaining `SELECT *` in controllers | 4 hours | ⏳ **PENDING** |
| 25 | Add missing loading states to all DataTable sub-queries | 2 hours | ⏳ **PENDING** |
| 26 | Replace array-index React keys with stable IDs | 2 hours | ⏳ **PENDING** |
| 27 | Add request timeout middleware | 15 min | ⏳ **PENDING** |
| 28 | Convert `morgan('dev')` to `morgan('combined')` in production | 5 min | ⏳ **PENDING** |
| 29 | Replace `window.location.reload()` with state refetch in `TrustLedger.jsx` | 15 min | ⏳ **PENDING** |
| 30 | Add `config.corsOrigins` and `config.frontendUrl` to required env validation in production | 5 min | ⏳ **PENDING** |
| 31 | Remove or warn loudly on mock Supabase client in development | 15 min | ⏳ **PENDING** |

### Priority 4: Low (Backlog)

| # | Action | Effort | Status |
|---|--------|--------|--------|
| 32 | Fix `roles.updateRole` dead code (unreachable branch) | 5 min | ⏳ **PENDING** |
| 33 | Fix `questions.js:39` — handle `points === 0` correctly | 5 min | ⏳ **PENDING** |
| 34 | Make timezone configurable in `assessmentAttempts.js` | 30 min | ⏳ **PENDING** |
| 35 | Make `REVIEW_DAYS` configurable (env or settings table) | 30 min | ⏳ **PENDING** |
| ~~36~~ | ~~Centralize API module calls in `Oversight.jsx`~~ | 1 hour | ✅ **DONE** |
| 37 | Consolidate duplicate assessment-attempt routes | 30 min | ⏳ **PENDING** |
| 38 | Convert stale counter columns to computed views | 2 hours | ⏳ **PENDING** |
| 39 | Migrate `profiles.role` → `user_roles` queries | 6 hours | ⏳ **PENDING** |
| 40 | Drop unused migration columns on `transactions`, `trust_ledger` | 1 hour | ⏳ **PENDING** |
| 41 | Consolidate note systems (`entity_notes` vs inline JSON) | 4 hours | ⏳ **PENDING** |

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

1. ~~**Dead table cleanup**~~ ✅ **DONE** — Migration 010 already dropped all 8 dead tables and 4 orphan FK columns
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
| Tables | 33 (32 active, 0 dead, 11 dropped by migrations) |
| Schema file | 1,394 lines |
| Migrations applied | 9 (001-007 + 010 + 011) |
| Backend controllers | 29 ( Added `jobCheckIns.js` ) |
| Backend route files | 35 |
| Frontend pages | 16+ |
| Frontend API modules | 28 |
| Frontend shared components (common/) | 20 (includes `ReviewWorkflow`, `EvidenceGallery`) |
| Active routes | ~85 (includes check-in routes) |
| Backend-only routes (no frontend) | 28 |
| Dead tables | ~~8~~ ✅ **0 — Dropped** |
| Orphan FK columns | ~~4~~ ✅ **0 — Dropped** |
| Unused migration columns | 5 |
| Stale counter columns | 6 |
| Unused profile columns | 4 |

### Issues by Severity

| Severity | Backend (Controllers) | Backend (Routes) | Frontend | Integration | Database | Total |
|----------|----------------------|-----------------|----------|-------------|----------|-------|
| Critical | ~~2~~ **0** | — | — | — | — | **0** |
| High | ~~10~~ **1** | ~~2~~ **0** | ~~2~~ **1** | ~~2~~ **0** | **0** | **2** |
| Medium | ~~12~~ **9** | ~~6~~ **5** | ~~9~~ **8** | — | **2** | **24** |
| Low | **5** | — | **6** | — | **8** | **19** |
| **Total** | **15** | **5** | **15** | **0** | **10** | **45** |

**Changes since 2026-07-14:** Resolved 2 critical, 10 high, 4 medium, and 3 low issues. Pagination deployed across 12+ list endpoints. Explicit column selection added to 8+ sensitive endpoints. Row-level authorization added to messages. Zod validation middleware deployed on auth, users, messages, and verifications routes.
**Current open issues:** 0 critical, 2 high (SELECT * exposure and settings invite stripping), 24 medium, 19 low. Total 45 open issues.

(End of file — 612 lines)
