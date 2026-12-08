# Phase 6 Implementation Summary — Certificate Studio, Issuance, Retrieval & Verification

## 1. Overview
Phase 6 delivers end-to-end credential design, strict attendance eligibility evaluation (`> 60%`), retry-safe certificate issuance, Brevo delivery outbox integration, public participant retrieval, controlled reissuance/revocation, and public authenticity verification for **IDEATE & INNOVATE (I&I)** cohorts organised by **Aurelith**.

---

## 2. Database Connection Consolidation & Schema Updates

### Database Audit Summary
- **Two Drizzle schema domains (intentionally scoped):**
  1. `drizzle/schema.ts` + `server/db.ts`: targets the legacy PostgreSQL `public` schema (`users`, `programs`, `registrations`, `emailConfig`, `emailTemplates`, `emailLogs`) powering legacy tRPC/auth compatibility.
  2. `src/shared/db/schema/ii*.ts` + `src/shared/db/index.ts` (`getIiDb()`): targets the isolated `ii` PostgreSQL schema (`pgSchema("ii")`) for Phases 1–6 and `supabase/migrations/0001..0006`.
- **Pool Consolidation Applied (`src/shared/db/client.ts`):**
  - Both `src/shared/db/index.ts` and `server/db.ts` now share a single `postgres` client pool (`getSharedPostgresClient`, `max: 5`, `prepare: false` for Supavisor transaction pooling).
  - Updated `src/shared/db/index.ts` and `drizzle.config.ts` to register `ii.ts`, `iiTablesPhase5.ts`, and `iiTablesPhase6.ts`.
  - Removed the duplicate `iiDpAccessPolicyEnum` definition in `src/shared/db/schema/iiTablesPhase5.ts` (already defined in `ii.ts`).

### Phase 6 Database Tables (`ii` Schema)
Created in `src/shared/db/schema/iiTablesPhase6.ts` and `supabase/migrations/0006_phase6_ii_certificates.sql` with RLS enabled and zero anonymous direct-table `SELECT` on sensitive tables:
1. `ii.certificate_templates`: Cohort-scoped template versions (`version_number`, `render_configuration`, `template_asset_id`, `status`, `is_active`).
2. `ii.certificate_eligibility_snapshots`: Persisted eligibility evaluations (`attended_sessions_count`, `total_applicable_sessions`, `attendance_rate`, `is_eligible`, `policy_snapshot`).
3. `ii.certificates`: Credential ledger with `certificate_id`, `certificate_id_suffix`, `holder_name_snapshot`, `normalized_holder_name`, `status` (`issued | revoked | superseded`), `superseded_by_id`, and partial unique invariant `uq_ii_certificates_active` on `(cohort_id, registration_id) WHERE status = 'issued'`.
4. `ii.certificate_issuance_jobs`: Idempotent issuance queue (`idempotency_key`, `attempt_count`, `status`, `last_error`).

---

## 3. Certificate ID Format, SVG Rendering & Reissue/Revocation Policy
- **Certificate ID Format:** `II-{COHORT_CODE}-{CRYPTO_HEX_10}` generated via `crypto.randomBytes(5)` (uppercase 10-char hex, non-sequential, high-entropy), with `certificate_id_suffix` storing the trailing 6 characters.
- **Deterministic Vector Rendering:** `renderCertificateSvg()` renders high-resolution vector SVGs (`1920x1080` default) layering custom Cloudinary artwork (or the built-in dark navy Aurelith vector frame) with normalized percentage text coordinates (`holderName`, `certificateId`, optional `cohortTitle` and `issueDate`), uploaded via Cloudinary or served on demand via signed download tokens (`/api/public/certificates/download?token=...`).
- **Controlled Reissue Policy:** Reissuing updates the holder name snapshot, marks the previous record `superseded` with `superseded_by_id` pointing to the new `issued` record, generates a new unique `certificate_id`, logs an audit entry, and enqueues a `certificate.reissued` Brevo outbox email.
- **Revocation Policy:** Mandatory administrative reason (stored in DB/audit log only — never exposed publicly). Immediately switches public verification status to `revoked` and invalidates download links (including unexpired signed tokens).

---

## 4. API Routes & Pages Implemented

### API Endpoints
- `POST /api/public/certificates/retrieve` — Strict Full Name + Unique Certificate ID matching with `RETRIEVAL_GENERIC_ERROR` parity across invalid names, unknown IDs, and unreleased windows (`certificate_release_at`), plus rate limiting.
- `GET /api/public/certificates/download` — Verifies HMAC-SHA256 signed 15-minute token and re-checks `status === "issued"` and `certificate_release_at`.
- `GET / POST /api/public/certificates/verify` — Supports Cohort listing (`GET`) and public verification (`POST`) via Method A (`cohort_suffix` with >=6 characters and strict single-match ambiguity guard) or Method B (`full_id`).
- `GET / POST /api/admin/certificates` — RBAC-protected (`certificates.read`, `certificates.issue`, `certificates.revoke`) endpoints for Studio (#6), Issuance (#7), and Records (#8).
- Updated `POST /api/media/cloudinary-signature` (`requireAnyPermission`) and `PATCH /api/admin/cohorts` (`triggerAutomaticCohortIssuanceIfReady` when a cohort transitions to `completed`).

### Public Routes & Components
- `/get-certificate`, `/1.0/certificate`, `/cohorts/[slug]/certificate` (`CertificateRetrieveView.tsx` + `certificate_release_at` gate).
- `/verify-certificate` (`CertificateVerifyView.tsx`).
- Updated `client/src/components/public/CohortDetailView.tsx` (`Cohort DP` -> `/dp` studio link; `Get Certificate` CTA shown only when `actions.showCertificate` is active) and `SiteHeader.tsx` footer links.

### Admin Modules (`Admin.tsx -> Certificates` Tab)
- `#6 Certificate Studio` (`CertificateStudioAdmin.tsx`): Upload artwork or use built-in vector canvas, adjust normalized text coordinates with live SVG preview, fork immutable versions, and activate published templates.
- `#7 Certificate Issuance` (`CertificateIssuanceAdmin.tsx`): Evaluate strict `>60%` eligibility snapshots, issue batch/selected certificates idempotently, and retry failed issuance jobs.
- `#8 Certificate Records` (`CertificateRecordsAdmin.tsx`): Filter/search certificates, monitor Brevo outbox email delivery status, execute controlled reissues, and revoke credentials.

---

## 5. Verification Summary
- Test suite: `src/modules/certificates/phase6.certificates.test.ts` (alongside existing unit/integration tests via `npm test`).
- Typecheck, Next.js production build, and ESLint verification recorded at completion.
