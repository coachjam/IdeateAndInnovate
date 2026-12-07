# Phase 1 Implementation Report — Architecture Foundation, Shared-DB Isolation & Security Core

**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Phase Specification:** `phase1.md`  
**Implementation Status:** Completed & Verified  
**Target Environment Compatibility:** Next.js 15 App Router, Shared Supabase PostgreSQL (`ii` schema), Supavisor Pooler (`prepare: false`), Local Ephemeral Memory Fallback (`ALLOW_MEMORY_DB=true` in non-production only)

---

## 1. Executive Summary

Phase 1 establishes the modular monolith architecture (`src/modules/*`, `src/shared/*`), strict shared-Supabase database isolation via dedicated PostgreSQL schema `ii`, canonical URL/environment validation, granular RBAC with 25 permissions across 8 system roles, append-only audit logging (`ii.audit_logs`), Supabase Row Level Security (RLS) baseline SQL, and an icon-first permission-aware Admin Console v2 shell—with zero regressions to existing public routes, legacy tRPC endpoints, or legacy `public.*` database tables.

---

## 2. Files Added, Modified & Retired (What Changed & Why)

### 2.1 Configuration & Tooling
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `tsconfig.json` | Modified | Added `@modules/*` (`./src/modules/*`) and `@src/*` (`./src/*`) aliases alongside existing `@/*`, `@shared/*`, and `@server/*` without breaking legacy `./shared/*` imports. Included `src/**/*` in TypeScript checking. |
| `tsconfig.test.json` | Modified | Mirrored `@modules/*`, `@src/*`, and `src/**/*` so test type-checking validates the modular monolith layer. |
| `vitest.config.ts` | Modified | Added `@modules` and `@src` resolve aliases and included `src/**/*.test.ts` and `src/**/*.spec.ts`. |
| `drizzle.config.ts` | Modified | Scoped Drizzle Kit strictly to `schema: "./src/shared/db/schema/ii.ts"`, `out: "./drizzle/ii"`, and `schemaFilter: ["ii"]` so Drizzle introspection/migration generation never inspects or alters `public.*` or sibling Aurelith schemas. |
| `package.json` / `package-lock.json` | Modified | Installed `@supabase/supabase-js` and `@supabase/ssr` for Supabase Auth SSR and service-role integrations. |

### 2.2 Shared Infrastructure Layer (`src/shared/*`)
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `src/shared/config/env.ts` | Added | Zod-validated server env loader (`getCanonicalEnv`), `normalizeOriginUrl` (blocking `javascript:` / `data:` / malformed schemes), `resolvePublicAppUrl`, and `buildAppUrl(path)` so invites, callbacks, sitemaps, and emails share one canonical URL builder. Enforces fail-closed DB validation in production. |
| `src/shared/errors/index.ts` | Added | Typed `AppError` hierarchy (`ValidationError` 400, `AuthenticationError` 401, `PermissionDeniedError` 403, `NotFoundError` 404, `ConflictError` 409, `RateLimitError` 429, `ConfigurationError` 503) and `toSafeErrorPayload()` stripping internal error stacks from HTTP responses. |
| `src/shared/logging/index.ts` | Added | Structured JSON logger (`logStructuredEvent`), `createCorrelationId()`, and recursive `sanitizeAuditMetadata()` that scrubs `password`, `secret`, `token`, `otp`, `verificationCode`, `codeHash`, `authorization`, `cookie`, `apiKey`, `serviceRole`, and `privateKey` fields. |
| `src/shared/validation/index.ts` | Added | Shared Zod primitives (`normalizedEmailSchema`, `safeHttpUrlSchema`), string normalizers (`normalizeEmail`, `normalizeDisplayName`), and privacy-preserving HMAC-SHA256 IP hashing (`hashIpAddress`, `extractRequestIp`). |
| `src/shared/rate-limit/index.ts` | Added | Reusable sliding-bucket rate limiter (`checkRateLimit`, `resetRateLimitsForTests`) for authentication, invitation, and public write endpoints in Phases 1–8. |
| `src/shared/db/schema/ii.ts` | Added | Authoritative Drizzle schema defining `iiSchema = pgSchema("ii")`, `ii.admin_status` enum, all 7 RBAC & audit tables, foreign keys, composite primary keys, and indexes. |
| `src/shared/db/index.ts` | Added | `getIiDb()` using `postgres(url, { prepare: false, ssl: "require" })` for Supabase Supavisor transaction pooler compatibility, strict production fail-closed guard, non-prod memory fallback guard, and `withTransaction()` wrapper. |
| `src/shared/auth/supabase.ts` | Added | `@supabase/ssr` `createSupabaseServerClient()` (with safe read-only RSC cookie handling) and `createSupabaseServiceClient()`, returning `null` safely when Supabase HTTP keys are not yet populated. |
| `src/shared/auth/session.ts` | Added | Unified `getCurrentAdminContext()`, `requireAdminSession()`, `requirePermission(key)`, and `requireAnyPermission(keys)` bridging Supabase Auth sessions and verified legacy `public.users` (`role === "admin"`) cookie sessions. |

### 2.3 Domain Modules (`src/modules/*`)
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `src/modules/administration/permissions.ts` | Added | Canonical 25 `PERMISSIONS` keys, 8 `DEFAULT_ROLES` (`ROLE_PERMISSION_MAP`), `AdminSessionContext` type, and client-safe `hasPermission` / `hasAnyPermission` helpers. |
| `src/modules/administration/memoryStore.ts` | Added | Cohesive pre-seeded in-memory store (`globalThis.__iiPhase1MemoryStore`) for non-production environments when `DATABASE_URL` is absent. |
| `src/modules/administration/repository.ts` | Added | Drizzle Postgres + memory fallback data layer for idempotent RBAC seeding (`ensureRbacSeeded`), session bridging (`findOrBridgeAdminProfile`), role assignment (`replaceAdminRolesInStore`), status updates (`updateAdminStatusInStore`), and atomic single-use scoped invitations (`acceptInvitationAtomicallyInStore`). |
| `src/modules/administration/service.ts` | Added | Business-rule layer enforcing minimum role selection, protection against stripping or suspending the last active `super_admin`, SHA-256 invitation token hashing, and transaction-coupled audit recording. |
| `src/modules/audit/index.ts` | Added | Strictly append-only `recordAuditEvent(txOrDb, input)` and `listAuditEvents(filter)` with no update or delete primitives exposed. |
| `src/modules/administration/phase1.rbac.test.ts` | Added | Unit + integration Vitest suite validating URL canonicalization, fail-closed prod DB env checks, audit metadata sanitization, all 8 roles across `requirePermission`, atomic invite redemption & replay protection, route CSRF/auth checks, and `ii` schema + RLS SQL isolation. |

### 2.4 Database Migration & RLS SQL
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `supabase/migrations/0001_phase1_ii_foundation.sql` | Added | Idempotent SQL migration creating `schema ii`, `ii.admin_status`, all 7 RBAC/audit tables, indexes, `ii.current_admin_has_permission(perm text)` helper, RLS policies on every table, and canonical role/permission seed statements. |

### 2.5 Next.js API Routes & Admin Console UI
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `app/api/admin/rbac/route.ts` | Added | `GET` (caller context + role matrix + admins/invites when holding `admins.manage`), `PATCH` (role assignment & status toggle), and `POST` (scoped invite creation/revocation) guarded by `isSameOriginRequest` + `requirePermission("admins.manage")`. |
| `app/api/admin/audit/route.ts` | Added | `GET` handler returning filtered `ii.audit_logs` records strictly gated by `requirePermission("audit.read")`. |
| `app/admin/page.tsx` | Modified | Loads both `getServerSessionUser()` and `getCurrentAdminContext()`, blocks suspended profiles via `<AdminAccessGate suspended />`, and passes `initialAdminContext` to the Admin shell. |
| `client/src/components/admin/AdminAccessGate.tsx` | Modified | Added explicit `suspended` feedback state so suspended administrators see an informative lock notice instead of an endless sign-in loop. |
| `client/src/pages/admin/RbacAdmin.tsx` | Added | Live RBAC governance UI embedded inside `Manage admins` allowing role assignment checkboxes, account suspension/reactivation, scoped role invite creation, and role-permission inspection. |
| `client/src/pages/admin/AuditRecordsAdmin.tsx` | Added | Live `Audit records` tab backed by `/api/admin/audit` with search filtering across actions, entities, actors, and correlation IDs. |
| `client/src/pages/Admin.tsx` | Modified | Upgraded into **Admin Console Shell v2**: permission-gated sidebar filtering across all live and upcoming v1.0 modules, icon-first collapsible `w-16` / `w-72` rail with icon tooltips and hover menu, clean active role indicator in the sticky header alongside `<ThemeToggle />`, and removal of remaining `rounded-full` pill tags and status dot telemetry. |

---

## 3. Isolated `ii.*` Schema, Indexes, Functions & RLS Baseline

All Phase 1 PostgreSQL objects reside exclusively inside `schema ii` (`supabase/migrations/0001_phase1_ii_foundation.sql` and `src/shared/db/schema/ii.ts`). Zero tables or policies in `public.*` were modified or dropped.

### 3.1 Enum & Tables Created
1. **Enum:** `ii.admin_status` (`'invited'`, `'active'`, `'suspended'`)
2. **`ii.admin_profiles`:** `id` (uuid PK), `auth_user_id` (uuid UNIQUE nullable), `legacy_user_id` (integer UNIQUE nullable), `email`, `normalized_email` (UNIQUE), `full_name`, `status` (`ii.admin_status`), `last_login_at`, `created_at`, `updated_at`, `created_by`, `updated_by`.
   - Indexes: `idx_ii_admin_profiles_status`, `idx_ii_admin_profiles_legacy_user_id`.
3. **`ii.admin_roles`:** `id` (uuid PK), `key` (UNIQUE), `name`, `description`, `is_system`, `created_at`, `updated_at`.
4. **`ii.admin_permissions`:** `id` (uuid PK), `key` (UNIQUE), `module`, `description`.
   - Index: `idx_ii_admin_permissions_module`.
5. **`ii.admin_role_permissions`:** `role_id` (FK -> `ii.admin_roles.id` ON DELETE CASCADE), `permission_id` (FK -> `ii.admin_permissions.id` ON DELETE CASCADE), composite PK `(role_id, permission_id)`.
6. **`ii.admin_user_roles`:** `admin_profile_id` (FK -> `ii.admin_profiles.id` ON DELETE CASCADE), `role_id` (FK -> `ii.admin_roles.id` ON DELETE CASCADE), `assigned_by` (FK -> `ii.admin_profiles.id` ON DELETE SET NULL), `assigned_at`, composite PK `(admin_profile_id, role_id)`.
7. **`ii.admin_invitations`:** `id` (uuid PK), `email`, `normalized_email`, `token_hash` (UNIQUE), `role_ids` (jsonb), `expires_at`, `accepted_at`, `revoked_at`, `created_by` (FK -> `ii.admin_profiles.id`), `created_at`.
   - Indexes: `idx_ii_admin_invitations_normalized_email`, `idx_ii_admin_invitations_expires_at`.
8. **`ii.audit_logs`:** `id` (uuid PK), `actor_admin_id` (FK -> `ii.admin_profiles.id` ON DELETE SET NULL), `actor_email_snapshot`, `action`, `entity_type`, `entity_id`, `correlation_id`, `summary` (jsonb), `ip_hash`, `created_at`.
   - Indexes: `idx_ii_audit_logs_created_at`, `idx_ii_audit_logs_action`, `idx_ii_audit_logs_entity`, `idx_ii_audit_logs_correlation_id`.

### 3.2 Security-Definer Helper & RLS Policies
- **Helper Function:** `ii.current_admin_has_permission(perm text)` (`SECURITY DEFINER`, `STABLE`, `SET search_path = ii, pg_catalog`), executable only by `authenticated` (`REVOKE ALL ... FROM PUBLIC`). Verifies `ii.admin_profiles.auth_user_id = auth.uid()` AND `status = 'active'` AND matching permission via role mapping.
- **RLS Enabled:** Enabled on all 7 `ii.*` tables.
- **Anonymous (`anon`) Role:** Explicit `FOR ALL TO anon USING (false) WITH CHECK (false)` deny-all policies on every Phase 1 table.
- **Authenticated (`authenticated`) Role:**
  - `ii.admin_profiles`: Self-read (`auth_user_id = auth.uid()`) or full management via `ii.current_admin_has_permission('admins.manage')`.
  - `ii.admin_roles`, `ii.admin_permissions`, `ii.admin_role_permissions`: Readable only by active admins (`status = 'active'`).
  - `ii.admin_user_roles`: Self-read or write/manage via `admins.manage`.
  - `ii.admin_invitations`: Restricted exclusively to `admins.manage`.
  - `ii.audit_logs`: Strictly append-only (`SELECT` gated by `ii.current_admin_has_permission('audit.read')`; `INSERT` limited to active admins; zero `UPDATE` or `DELETE` policies).
- **Service-Role / Postgres Pooler Boundary:** Privileged server code using Postgres (`DATABASE_URL`) or `SUPABASE_SERVICE_ROLE_KEY` must call `requireAdminSession()` / `requirePermission()` in application code prior to querying or mutating `ii.*` tables.

---

## 4. Auth Transition & Legacy Admin Bridge Strategy

During Phase 1, administrators can authenticate via either:
1. **Supabase Auth SSR (`createSupabaseServerClient()`):** When `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are configured, `getCurrentAdminContext()` checks `supabase.auth.getUser()` and resolves an existing `ii.admin_profiles` row matching `auth_user_id` or `normalized_email` (with `allowLegacyBridge: false` — zero self-signup).
2. **Legacy Local Session Cookie Bridge (`getServerSessionUser()`):** When signing in via the existing `/auth` cookie flow (`public.users` where `role = 'admin'`), `findOrBridgeAdminProfile(..., { allowLegacyBridge: true })` looks up the admin in `ii.admin_profiles` by `legacy_user_id` or `normalized_email`.
   - **First-Time Bridge:** If no `ii.admin_profiles` row exists yet for a verified legacy admin, Phase 1 atomically creates an active `ii.admin_profiles` record linked via `legacy_user_id`, assigns the `super_admin` baseline role (matching pre-Phase 1 single-role admin parity so existing admins are never locked out), and logs `admin.legacy_bridged` to `ii.audit_logs`.
   - **Post-Bridge Governance:** Once an `ii.admin_profiles` row exists, its assigned RBAC roles and `status` (`active` / `suspended`) are authoritative; changing roles to `cohort_manager` or suspending an account inside RBAC Governance immediately constrains or blocks access in `requireAdminSession()` and `Admin.tsx`.

---

## 5. Downstream Module Impact & Environment Variables

### 5.1 Impact on Phases 2–9 & Legacy Compatibility
- **Zero Legacy Regression:** `/`, `/programs`, `/register`, `/partner`, `/contact`, `/auth`, `/admin`, `/api/trpc/*`, `/api/cron/reminders`, and all 11 existing Admin tabs remain operational.
- **Ready Foundation for Phases 2–8:** Subsequent domain schemas (`cohorts`, `registrations`, `attendance_sessions`, `dp_templates`, `certificates`, `partnerships`, `email_outbox`, `gallery_assets`) will define tables inside `iiSchema` (`src/shared/db/schema/ii.ts`), call `requirePermission(...)`, write to `recordAuditEvent(...)`, and mount into the corresponding permission-gated sidebar tabs already scaffolded in `client/src/pages/Admin.tsx`.
- **Role-Based Admin Invites:** `/api/admin/rbac` issues scoped single-use SHA-256 hashed invites (`?ii_invite=...`) without altering legacy `public.adminInvites`. Full cutover of `/auth` invitation redemption UI to Supabase Auth onboarding is scheduled alongside Phase 9 cleanup.

### 5.2 Environment Variables
- Validated by `src/shared/config/env.ts` and documented in `.env.example`:
  - Production requires `DATABASE_URL` (or `POSTGRES_URL`) and fails closed if missing (`ALLOW_MEMORY_DB` is ignored when `NODE_ENV === "production"`).
  - `PUBLIC_APP_URL` / `NEXT_PUBLIC_APP_URL` drive canonical links via `buildAppUrl()`.
  - `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and server-only `SUPABASE_SERVICE_ROLE_KEY` activate Supabase Auth SSR and service-role clients when populated.

---

## 6. Verification Results

All automated checks ran after the final code edit:

| Check | Command / Tool | Outcome | Details |
| :--- | :--- | :--- | :--- |
| TypeScript Check | `npm run check` (`tsc --noEmit && tsc -p tsconfig.test.json --noEmit`) | **PASSED** | Zero errors across app, client, server, `src/*`, and test suites. |
| Test Suite | `npm test` (`vitest run`) | **PASSED** | **9 test files passed / 43 tests passed** (36 existing security, program, scheduler, SEO, and auth tests + 7 new Phase 1 isolation, RBAC, invite, audit sanitization, route guard, and RLS SQL tests in `src/modules/administration/phase1.rbac.test.ts`). |
| ESLint | `lint_applet` (`eslint .`) | **PASSED** | Zero errors and zero warnings across `app/`, `client/`, `server/`, and `src/`. |
| Production Build | `compile_applet` (`npm run build`) | **PASSED** | Full Next.js 15 production build succeeded cleanly (`Build succeeded - the applet is compiled`). |
| Database Migration Execution Note | `supabase/migrations/0001_phase1_ii_foundation.sql` | **SQL Verified / Pending Live DB Apply** | SQL syntax, `ii` schema isolation, RLS definitions, and Drizzle table mapping verified statically and via Vitest; apply `0001_phase1_ii_foundation.sql` against the live shared Supabase database when `DATABASE_URL` is connected. |
