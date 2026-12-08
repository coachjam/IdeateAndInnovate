# Phase 3 Implementation Report — Configurable Cohort Registration & Participant Management

**Project**: IDEATE & INNOVATE (I&I) — Organised by Aurelith  
**Phase**: Phase 3 (per `phase3.md`, `architecture-implementation.md`, and `product brief.md`)  
**Status**: Implemented & Verified (`npm run check`, `npm test`, `compile_applet`, `lint_applet` passing)

---

## 1. Summary of Changes & Rationale

Phase 3 replaces static cohort sign-up forms with a fully configurable, per-cohort registration engine, transactional outbox notification delivery, immutable form versioning, and a dedicated Admin Console module — while keeping legacy Phase 1/2 routes intact and strictly isolating all new database tables inside the `ii` PostgreSQL schema.

### A. Database Schema & Row-Level Security (`ii` Schema Isolation)
- **`src/shared/db/schema/ii.ts`**: Added Drizzle schema enums (`ii.registration_status`, `ii.form_field_type`, `ii.form_version_status`, `ii.outbox_status`) and six normalized tables:
  - `ii.participants` — participant contact record (`normalized_email` unique index, `normalized_name` index), strictly non-login (no auth/password columns).
  - `ii.registration_form_versions` — per-cohort versioned form container (`version_number`, `draft` / `published` / `archived`).
  - `ii.registration_form_fields` — dynamic field definitions supporting all 9 field types (`text`, `textarea`, `email`, `phone`, `select`, `multiselect`, `checkbox`, `url`, `country`), `placeholder`, `help_text`, `options`, `is_required`, `validation_rules`, and `display_order`.
  - `ii.registrations` — cohort enrollment row with unique `II-REG-XXXXXX` reference, status lifecycle (`pending`, `accepted`, `rejected`, `waitlisted`, `withdrawn`), `consent_version`, `consent_accepted_at`, and a partial unique index (`uq_ii_registrations_active_cohort_participant`) preventing duplicate active (`pending | accepted | waitlisted`) submissions per participant per cohort while preserving withdrawn/rejected history.
  - `ii.registration_answers` — structured text/JSON answers tied explicitly to both `registration_id` and `form_version_id`.
  - `ii.outbox_events` — idempotent transactional outbox for notification delivery (`pending`, `processing`, `completed`, `failed`, `dead_letter`).
- **`supabase/migrations/0003_phase3_ii_registration_outbox.sql`**: Idempotent DDL, indexes, partial unique index, RLS enabled across all 6 tables (`anon` read-only solely for published cohort form definitions; zero `anon` read/write access on PII/outbox tables; permission-scoped `authenticated` admin RLS), and initial published `v1` form fields seeded for `Ideate & Innovate 1.0`.
- **`src/modules/administration/memoryStorePhase3.ts` & `src/modules/administration/memoryStore.ts`**: Added in-memory Phase 3 tables and seeded Edition 1.0 form fields for local development and tests when `DATABASE_URL` is absent.

### B. Transactional Outbox & Registration Domain Logic
- **`src/modules/outbox/service.ts`**:
  - `enqueueOutboxEvent` writes inside the active DB transaction with strict `idempotency_key` deduplication.
  - `buildRegistrationEmailContent` renders HTML + plain-text messages for `registration.accepted`, `registration.submitted`, `registration.rejected`, `registration.waitlisted`, and `registration.withdrawn`, escaping all dynamic values via `escapeHtml` and validating URLs (`http`/`https`) before including `officialGroupLink` / `officialChannelLink` exclusively on acceptance.
  - `processOutboxEventById` and `dispatchPendingOutboxEvents` integrate with `server/mailer.ts` (`sendConfiguredEmail`), track attempts with exponential backoff, and transition permanently failing events to `dead_letter` after 5 attempts.
- **`src/modules/registrations/schemas.ts`**:
  - Client-safe Zod schema factory (`buildRegistrationSubmissionSchema`) generating runtime field validators dynamically for every `ii_form_field_type`, `validationRules`, and required consent version.
- **`src/modules/registrations/service.ts`**:
  - `getPublicCohortRegistrationForm`: Serves active published form schema + registration window status while withholding private group/channel links before acceptance.
  - `submitCohortRegistration`: Enforces lifecycle (`upcoming`/`active`), `registrationEnabled`, and `[registrationOpensAt, registrationClosesAt]` window; atomically upserts `ii.participants`, checks active duplicate registrations without leaking PII, writes `ii.registrations` (`accepted` for `automatic` mode, `pending` for `manual` mode), stores `ii.registration_answers`, enqueues outbox event inside `withTransaction`, and triggers immediate non-blocking mail dispatch.
  - `getCohortFormBuilderState` & `saveCohortFormConfiguration`: Allows editing fields, options, validation rules, ordering, and `automatic` vs `manual` approval mode. Automatically preserves immutability by archiving published versions that already have submissions and incrementing `version_number + 1`.
  - `listRegistrationsPaginated`, `getRegistrationDetail`, `reviewRegistration`, and `exportRegistrationsCsv`: Server-paginated filtering/search, inspection details mapped to each submission's exact `formVersionId` labels, status transitions with outbox notifications, formula-injection-neutralized dynamic CSV export, and `ii.audit_logs` tracking.

### C. Public & Admin API Endpoints
- `GET /api/cohorts/[slug]/registration-form` (`app/api/cohorts/[slug]/registration-form/route.ts`)
- `GET` & `POST /api/cohorts/[slug]/register` (`app/api/cohorts/[slug]/register/route.ts`) — IP-hashed & per-email rate limiting via `checkRateLimit`.
- `GET`, `POST`, & `PATCH /api/admin/cohorts/[cohortId]/registration-form` (`app/api/admin/cohorts/[cohortId]/registration-form/route.ts`) — gated by `COHORTS_READ` / `COHORTS_UPDATE` + `isSameOriginRequest`.
- `GET` & `PATCH /api/admin/registrations` (`app/api/admin/registrations/route.ts`) — paginated list, single-record detail inspection (`?id=`), and review actions gated by `REGISTRATIONS_READ` / `REGISTRATIONS_REVIEW` + `isSameOriginRequest`.
- `GET /api/admin/registrations/export` (`app/api/admin/registrations/export/route.ts`) — gated by `REGISTRATIONS_EXPORT`, returning UTF-8 BOM CSV with formula neutralization and audit log entry.

### D. Public UI & Admin Console Module #3
- **Public Cohort Registration UI**:
  - `client/src/components/public/DynamicRegistrationForm.tsx`: Renders all 9 field types cleanly using platform `.ii-input` / `.ii-btn-primary` tokens, Privacy/Terms consent checkbox (`v2026-01`), and confirmation view displaying `II-REG-XXXXXX`, approval status, and community links only when `status === 'accepted'`.
  - `app/cohorts/[slug]/register/page.tsx` and `app/1.0/register/page.tsx`.
  - Updated `client/src/components/public/CohortCard.tsx` and `client/src/components/public/CohortDetailView.tsx` to route Cohort `Register` buttons directly to `/1.0/register` or `/cohorts/[slug]/register`.
- **Admin Console Module #3**:
  - `client/src/components/admin/CohortFormBuilder.tsx` embedded inside `client/src/pages/admin/CohortsV2Admin.tsx`: Live custom field editor (add/remove/reorder fields, edit labels/keys/types/options/required/validation bounds, save drafts, publish immutable versions, inspect version history).
  - `client/src/pages/admin/RegistrationsV2Admin.tsx` wired into `client/src/pages/Admin.tsx` (`Registrations` tab with toggle to `Legacy Registrations`): Server-paginated queue, status tabs, cohort & search filters, inspection drawer with dynamic Q&A answers, accept/waitlist/reject/withdraw controls with reviewer note, and audited CSV export.

---

## 2. Files Affected

- **Created**:
  - `supabase/migrations/0003_phase3_ii_registration_outbox.sql`
  - `src/modules/administration/memoryStorePhase3.ts`
  - `src/modules/outbox/service.ts`
  - `src/modules/registrations/schemas.ts`
  - `src/modules/registrations/service.ts`
  - `src/modules/registrations/phase3.registrations.test.ts`
  - `app/api/cohorts/[slug]/registration-form/route.ts`
  - `app/api/cohorts/[slug]/register/route.ts`
  - `app/api/admin/cohorts/[cohortId]/registration-form/route.ts`
  - `app/api/admin/registrations/route.ts`
  - `app/api/admin/registrations/export/route.ts`
  - `client/src/components/public/DynamicRegistrationForm.tsx`
  - `app/cohorts/[slug]/register/page.tsx`
  - `app/1.0/register/page.tsx`
  - `client/src/components/admin/CohortFormBuilder.tsx`
  - `client/src/pages/admin/RegistrationsV2Admin.tsx`
- **Modified**:
  - `src/shared/db/schema/ii.ts`
  - `src/modules/administration/memoryStore.ts`
  - `client/src/components/public/CohortCard.tsx`
  - `client/src/components/public/CohortDetailView.tsx`
  - `client/src/pages/admin/CohortsV2Admin.tsx`
  - `client/src/pages/Admin.tsx`

---

## 3. Verification Results

- `npm run check`: Passed (`tsc --noEmit && tsc -p tsconfig.test.json --noEmit`, 0 errors).
- `npm test`: Passed (`11` test files, `55` tests passing including `7` Phase 3 test suites covering all 9 field types, lifecycle/window gating, automatic vs. manual approval, duplicate/withdrawal rules, immutable form versioning, outbox idempotency & retry dead-lettering, HTML escaping, RBAC, audit logging, CSV formula neutralization, and SQL RLS).
- `compile_applet`: Passed (Next.js production build succeeded).
- `lint_applet`: Passed (`eslint .`, 0 errors).

---

## 4. Operational Notes

- Apply `supabase/migrations/0003_phase3_ii_registration_outbox.sql` against your Supabase Postgres database alongside `0001` and `0002` before enabling production database mode (`DATABASE_URL`).
- Legacy `/register`, `/programs`, and tRPC endpoints remain functional and unchanged for existing links and records.
