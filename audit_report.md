# GAWA Admin System Audit Report

Date: 2026-07-08
Scope: frontend, backend, and Supabase integration

## Executive Summary
The current admin system is functional at a high level, but it has several high-risk issues that should be addressed before production use. The most important concerns are authentication and authorization gaps, a password-reset flow mismatch, and the use of a service-role Supabase client in backend logic without a strong validation layer. The frontend also has a current testability/runtime issue around auth context usage.

No implementation changes were made during this audit. The next step is to confirm which remediation actions should be prioritized.

## Verification Snapshot
- Frontend tests currently fail with an auth-context error while rendering the Settings page.
- Evidence: `npm test --prefix frontend`
- Result: 1 failed test, 1 passed test, plus a worker crash after the failure.

## Findings by Severity

### Critical
1. Password reset flow mismatch
- Backend controller: [backend/controllers/auth.js](backend/controllers/auth.js)
- Frontend API call: [frontend/src/api/auth.js](frontend/src/api/auth.js)
- Issue: the frontend sends `{ email, token, newPassword }`, but the backend expects `{ accessToken, newPassword }` and ignores `token`. This will break password resets in practice.

2. Hardcoded or weak secret handling risk
- Config file: [backend/config/index.js](backend/config/index.js)
- Issue: the application relies on environment-driven secrets, but the code path is brittle and can fall back to weak defaults in some deployments. This is a high-risk authentication concern.

### High
3. Authorization is partially enforced by application code, but several routes are exposed without strong auth guards
- Route definitions: [backend/routes/assessments.js](backend/routes/assessments.js)
- Issue: assessment endpoints are mounted without authentication middleware on several routes, which could expose sensitive assessment data or write operations to unauthenticated callers.

4. Service-role Supabase access is powerful and broad
- Backend client setup: [backend/db/supabase.js](backend/db/supabase.js)
- Middleware: [backend/middleware/auth.js](backend/middleware/auth.js)
- Issue: the backend uses a service-role client for most data access, which bypasses RLS by design. That is acceptable for a trusted backend, but it increases the impact of any misuse or bug in controller logic.

5. Missing server-side request validation
- Controllers across [backend/controllers](backend/controllers)
- Issue: request bodies are used directly without schema validation, increasing the risk of malformed input, inconsistent data, and security bypasses.

### Medium
6. Frontend auth context is not resilient when components mount outside an auth provider
- Context file: [frontend/src/context/AuthContext.jsx](frontend/src/context/AuthContext.jsx)
- Consumer: [frontend/src/pages/Settings.jsx](frontend/src/pages/Settings.jsx)
- Issue: tests and potentially some render paths crash because `useAuth()` throws when the provider is missing.

7. Audit logging is not durable
- Middleware: [backend/middleware/auditLogger.js](backend/middleware/auditLogger.js)
- Issue: audit records are written in a best-effort manner and are not persisted in a robust, queryable store. This weakens investigations and compliance posture.

8. Supabase schema policies are present but should be reviewed for defense-in-depth and consistency
- Schema file: [backend/db/schema.sql](backend/db/schema.sql)
- Issue: RLS policies exist, but the backend relies heavily on service-role access, so the policies should be treated as defense-in-depth rather than primary access control.

## Frontend Findings
- The shared API client is very thin and does not currently include retry logic, offline handling, or structured error handling beyond throwing the raw response.
- The auth flow stores tokens in localStorage, which is convenient but not ideal for high-security environments. Consider short-lived tokens and stronger storage patterns.

## Backend Findings
- Several controllers use broad column selection and repeated queries that could be optimized.
- The current route and controller pattern is consistent, but there is no shared validation layer, which makes maintenance more error-prone.

## Supabase / Database Findings
- The schema includes many indexes and RLS policies, which is a good baseline.
- The database design would benefit from a more deliberate migration strategy and stronger validation around critical tables and update flows.
- The service-role client means the backend is effectively trusted; any bug in route/controller logic can mutate or read data broadly.

## Recommended Next Actions
1. Fix the password reset flow mismatch.
2. Add server-side validation to the highest-risk endpoints.
3. Add auth guard coverage for assessment and other sensitive routes.
4. Improve frontend auth resilience and test coverage.
5. Review the service-role usage model and reduce its scope where possible.

## Confirmation Request
No changes have been applied yet. If you want me to proceed, please confirm which of the following actions you want prioritized first:
- A) Fix authentication and reset-password issues
- B) Harden backend authorization and validation
- C) Improve frontend auth resilience and tests
- D) Perform a deeper Supabase schema and RLS audit with concrete remediation steps

Please include the expected impact you want from the chosen action so I can proceed safely and intentionally.
