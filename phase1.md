# Phase 1 Specification — Architecture Foundation, Shared-DB Isolation & Security Core

**File:** `phase1.md`  
**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Status:** Ready for Implementation  
**Depends On:** `product brief.md` (v1.0), `architecture-implementation.md` (v1.0), `design.md`  
**Implementation Report Required On Completion:** `phase1 Implementation phase.md` (repo root)

---

## 1. Objective

Establish the modular monolith architecture, shared-Supabase database isolation (`ii` PostgreSQL schema), canonical environment/URL configuration, Supabase Auth + granular RBAC security foundation, Row Level Security (RLS) patterns, and permission-aware Admin Console shell—without breaking existing live public/admin routes or colliding with legacy `public.*` or sibling Aurelith database tables.

---

## 2. Current Codebase Context & Constraints

- **Existing Backend:** Monolithic `server/db.ts` (1,735 lines), `server/routers.ts` (tRPC v11), `server/local-auth.ts` (`scrypt` + JWT cookies against `public.users` and `public.adminInvites`), `server/_core/env.ts`.
- **Existing Schema:** `drizzle/schema.ts` uses unprefixed `public` tables (`users`, `programs`, `registrations`, `auditLogs`, `emailConfig`, etc.) managed via `drizzle.config.ts` without a `schemaFilter`.
- **Critical Constraint — Shared Supabase Database:** This Supabase project/database is shared across the Aurelith ecosystem and already hosts legacy `public.*` tables. All new I&I v1.0 database objects **MUST** be strictly isolated so Drizzle migrations and runtime queries never collide with or drop sibling tables.
- **Zero Regression Constraint:** Legacy routes (`/`, `/programs`, `/register`, `/partner`, `/contact`, `/auth`, `/admin`, `/api/trpc/*`, `/api/cron/reminders`) must continue functioning while `src/modules/*` and `src/shared/*` are introduced in parallel.

---

## 3. Scope & Deliverables

### 3.1 Modular Monolith Directory Structure
Introduce the layered architecture alongside existing `app/`, `client/`, and `server/`:
```text
src/
  modules/
    administration/   # Admin profiles, roles, permissions, RBAC checks, admin invites
    audit/            # Append-only audit writer & query repository
  shared/
    auth/             # Supabase Auth SSR/server session + legacy bridge + requirePermission()
    config/           # Validated server env & canonical PUBLIC_APP_URL builder
    db/               # Drizzle Postgres client (ii schema), transaction helper, memory fallback guard
    errors/           # Typed AppError hierarchy & safe API/Server Action error serialization
    logging/          # Structured logger with correlation/request IDs & PII scrubbing
    rate-limit/       # Shared endpoint rate limiter & IP/key bucket helpers
    validation/       # Shared Zod primitives & string/slug/email/timezone normalizers
```
- Update `tsconfig.json` path aliases cleanly (e.g., `@/*`, `@server/*`, `@modules/*`, `@shared/*`) so Server Components, Server Actions, Route Handlers, and Vitest tests resolve imports cleanly.
- **API Transport Strategy:** New v1.0 domain modules use **React Server Components + Next.js Server Actions + Route Handlers** (`/api/*`) calling shared application services in `src/modules/*`. Legacy tRPC procedures remain intact for backwards compatibility until retired in Phase 9.

### 3.2 Shared Supabase Database Isolation (`ii` Schema)
1. **Dedicated PostgreSQL Schema:**
   - All v1.0 tables, enums, sequences, and helper functions live inside `CREATE SCHEMA IF NOT EXISTS ii;`.
   - Use `pgSchema("ii")` in Drizzle schema files (`src/shared/db/schema/*.ts` or `src/modules/*/schema.ts`).
2. **Protect `drizzle.config.ts` & Migrations:**
   - Configure `schemaFilter: ["ii"]` in `drizzle.config.ts` (and dedicated migration output folder e.g. `drizzle/ii/` or controlled SQL migrations in `supabase/migrations/`) so `drizzle-kit generate`/`migrate` **never** inspects or drops `public.*` or sibling Aurelith schemas.
   - Never run unreviewed `drizzle-kit push` against a shared database.
3. **Database Client & Pooler Support (`src/shared/db/index.ts`):**
   - Preserve `postgres(url, { prepare: false, ssl: "require" })` for Supabase Supavisor transaction pooler compatibility (port `6543`).
   - Support `ALLOW_MEMORY_DB=true` **only** when `NODE_ENV !== "production"` and no DB URL is supplied; keep strict fail-closed error in production.
   - Export a clean transaction wrapper `withTransaction(fn)` for atomic domain writes + outbox/audit writes.

### 3.3 Canonical Environment & URL Configuration (`src/shared/config/env.ts`)
- Reconcile and validate environment variables via Zod on server bootstrap/access:
  - **App:** `NODE_ENV`, `PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_URL`
  - **Database:** `DATABASE_URL`, `POSTGRES_URL`, `ALLOW_MEMORY_DB`
  - **Supabase Auth / Client / Storage:** `NEXT_PUBLIC_SUPABASE_URL` (fallback `SUPABASE_URL`), `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
  - **Legacy Compatibility (during cutover):** `JWT_SECRET`, `BOOTSTRAP_ADMIN_TOKEN`, `BREVO_API_KEY`, `CRON_SECRET`
  - **Future-ready Optional Placeholders (Phase 5–8):** `CLOUDINARY_*`, `BREVO_SENDER_*`, `PAYSTACK_*`, `JOB_RUNNER_SECRET`
- Export `buildAppUrl(path)` and canonical config so email links, redirects, sitemaps, and callbacks never hardcode domains.
- Update `.env.example` documenting all required/optional keys (with no real secrets).

### 3.4 Administrator Authentication, RBAC Schema & Safe Auth Strategy
Follow `architecture-implementation.md` §6:
1. **Supabase Auth Integration + Safe Legacy Bridge:**
   - Implement `@supabase/ssr` / `@supabase/supabase-js` server/browser clients (`src/shared/auth/supabase.ts`) for administrator login, logout, session refresh, and invite/password onboarding.
   - Preserve a controlled migration/bridge path for existing `public.users` (`role = 'admin'`) accounts (either dual-check transition helper or admin-initiated Supabase account linking/invite) so existing administrators are never locked out during Phase 1 rollout.
   - Public participant accounts remain **disabled** (zero self-signup for participants or admins).
2. **RBAC Database Tables (in `ii` schema):**
   - `ii.admin_profiles` (`id` uuid PK, `auth_user_id` uuid UNIQUE nullable during pre-link, `legacy_user_id` int nullable, `email`, `normalized_email` UNIQUE, `full_name`, `status` [`invited` | `active` | `suspended`], `last_login_at`, `created_at`, `updated_at`, `created_by`, `updated_by`)
   - `ii.admin_roles` (`id` uuid PK, `key` text UNIQUE, `name` text, `description` text, `is_system` boolean, `created_at`, `updated_at`)
   - `ii.admin_permissions` (`id` uuid PK, `key` text UNIQUE, `module` text, `description` text)
   - `ii.admin_role_permissions` (`role_id` FK → `ii.admin_roles.id`, `permission_id` FK → `ii.admin_permissions.id`, composite PK)
   - `ii.admin_user_roles` (`admin_profile_id` FK → `ii.admin_profiles.id`, `role_id` FK → `ii.admin_roles.id`, `assigned_by`, `assigned_at`, composite PK)
   - `ii.admin_invitations` (`id` uuid PK, `email`, `token_hash` UNIQUE, `role_ids` jsonb, `expires_at`, `accepted_at`, `revoked_at`, `created_by`, `created_at`)
3. **Default Seeded Roles & Permissions Matrix:**
   - Seed canonical permission keys from `architecture-implementation.md` §6.2: `cohorts.read|create|update|publish`, `registrations.read|export|review`, `attendance.read|manage|override`, `dp.manage`, `certificates.read|issue|revoke`, `partnerships.read|review|publish|refund`, `gallery.manage`, `people.manage`, `communications.send`, `content.manage`, `settings.manage`, `admins.manage`, `audit.read`.
   - Seed baseline roles: `super_admin`, `cohort_manager`, `registration_manager`, `attendance_manager`, `certificate_manager`, `partnership_manager`, `gallery_manager`, `communications_manager`.
4. **Server Enforcement Helpers:**
   - `requireAdminSession()` and `requirePermission(permissionKey)` used by every admin Server Action, Route Handler, and Server Component loader.

### 3.5 Append-Only Audit Foundation (`ii.audit_logs`)
- Table `ii.audit_logs`: `id` (uuid PK), `actor_admin_id` (uuid nullable for system events), `actor_email_snapshot` (text), `action` (text), `entity_type` (text), `entity_id` (text), `correlation_id` (text), `summary` (jsonb — strictly sanitized diff, never secrets/codes/full PII), `ip_hash` (text nullable), `created_at` (timestamptz).
- Create `recordAuditEvent(txOrDb, input)` service enforcing append-only inserts (no update/delete helpers exposed).

### 3.6 Supabase Row Level Security (RLS) Baseline
- Enable RLS on all `ii.*` tables created in Phase 1.
- Create security-definer helper SQL function `ii.current_admin_has_permission(perm text)` scoped cleanly inside `ii`.
- Enforce **deny-all default** for `anon` and `authenticated` non-admin clients on `ii.admin_*` and `ii.audit_logs`.
- Document service-role boundary: server repositories using `SUPABASE_SERVICE_ROLE_KEY` or Postgres pooler MUST validate `requirePermission()` in application code before executing privileged queries.

### 3.7 Admin Console Shell v2 Upgrade (`/admin` & `design.md`)
- Refactor `client/src/pages/Admin.tsx` into a permission-aware shell supporting both existing legacy tabs (live) and clean placeholders/slots for upcoming Product Brief v1.0 modules (hidden unless user holds the module's read permission).
- Enforce `design.md` rules:
  - Collapsible icon-first sidebar rail (`w-72` expanded / `w-16` icon-only collapsed with hover menu) using `lucide-react` icons only.
  - Sticky header with icon-only `<ThemeToggle />`.
  - No `rounded-full` decorative capsule badges.

---

## 4. Acceptance Criteria

1. All Phase 1 tables, enums, and functions exist strictly inside schema `ii` with `schemaFilter: ["ii"]` in `drizzle.config.ts`; running migration generation produces zero diffs against `public.*`.
2. Legacy routes (`/`, `/programs`, `/register`, `/admin`, `/api/trpc/*`, `/api/cron/reminders`) continue working with zero regressions.
3. Server-side `requirePermission()` rejects unauthenticated users (`401`) and admins lacking the specific permission (`403`), even if triggered directly via API/Server Action.
4. Super Administrator bootstrap/login/invite flows work safely with `ii.admin_profiles` + `ii.audit_logs` recording correlation IDs and sanitized metadata.
5. Supabase RLS is enabled on all Phase 1 `ii.*` tables and blocks anonymous reads/writes.
6. Admin shell respects Dark & Light modes, collapses to an icon-first rail, and hides unauthorized modules cleanly.

---

## 5. Testing & Verification Requirements

- **Unit Tests (`vitest`):**
  - `requirePermission()` evaluation across all seeded roles (`super_admin` vs scoped roles).
  - Canonical `buildAppUrl()` normalization and env validation edge cases (missing `PUBLIC_APP_URL`, production DB fail-closed check).
  - Audit payload sanitizer stripping forbidden keys (`password`, `token`, `otp`, `secret`).
- **Integration Tests:**
  - Migration cleanliness against Postgres (`ii` schema created; `public` untouched).
  - RLS boundary verification ensuring `anon` cannot select/insert `ii.admin_profiles` or `ii.audit_logs`.
  - Admin invite creation → atomic acceptance → role assignment → audit log creation.
- **Build & Static Checks:**
  - `npm run check`, `npm run lint`, `npm test`, and `npm run build` all pass cleanly.

---

## 6. Post-Implementation Deliverable (Mandatory)

Upon completing Phase 1 implementation and verification, you **MUST** create `phase1 Implementation phase.md` in the repository root documenting:
- Exact files added, modified, or retired and **why** each change was made.
- Exact `ii.*` schema objects, enums, indexes, and RLS policies created.
- Auth transition/bridge details and how existing admin accounts map to `ii.admin_profiles`.
- Impact on downstream modules, legacy compatibility, and environment variables.
- Exact verification command results (`npm run check`, `npm run lint`, `npm test`, `npm run build`, and migration output).
