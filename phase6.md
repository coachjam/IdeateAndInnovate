# Phase 6 Specification — Certificate Studio, Issuance, Retrieval & Verification

**File:** `phase6.md`  
**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Status:** Pending Phase 5  
**Depends On:** `phase1.md`, `phase4.md`, `phase5.md`, `product brief.md` (§11), `architecture-implementation.md` (§5.6, §9.3, §11.4)  
**Implementation Report Required On Completion:** `phase6 Implementation phase.md` (repo root)

---

## 1. Objective

Implement end-to-end **Certificate Lifecycle Management** treating **Eligibility**, **Issuance**, **Retrieval**, and **Public Verification** as distinct auditable workflows—supporting both **Automatic** and **Manual** issuance modes, retry-safe generation, high-entropy non-sequential Certificate IDs, revocation/reissue procedures, and **Admin Modules #6 (Certificate Studio), #7 (Certificate Issuance), and #8 (Certificate Records)**.

---

## 2. Scope & Deliverables

### 2.1 Database Schema (`ii` Schema)
1. **`ii.certificate_templates`:**
   - `id` (uuid PK), `cohort_id` (uuid FK → `ii.cohorts.id`), `version_number` (integer), `name` (text), `template_asset_id` (uuid FK → `ii.media_assets.id`), `render_configuration` (jsonb validated schema using normalized coordinates `{ holderName: { x, y, maxWidth, fontSizeRatio, fontWeight, color, align }, certificateId: { x, y, maxWidth, fontSizeRatio, color, align } }`), `status` (`draft` | `published` | `archived`), `is_active` (boolean), `created_by`, `created_at`, `updated_at`.
   - **Immutability Rule:** Published template versions used by any issued certificate are immutable; updates create `version_number + 1`.
2. **`ii.certificate_eligibility_snapshots`:**
   - `id` (uuid PK), `cohort_id` (uuid FK), `registration_id` (uuid FK), `attended_sessions_count` (integer), `total_applicable_sessions` (integer), `attendance_rate` (numeric(6,2) exact decimal), `is_eligible` (boolean — `attendance_rate > 60`), `policy_snapshot` (jsonb), `evaluated_at` (timestamptz), `evaluated_by` (uuid nullable), `UNIQUE(cohort_id, registration_id, evaluated_at)` / latest snapshot index.
3. **`ii.certificates`:**
   - `id` (uuid PK), `cohort_id` (uuid FK), `registration_id` (uuid FK), `certificate_template_id` (uuid FK), `eligibility_snapshot_id` (uuid FK nullable), `certificate_id` (text UNIQUE — high-entropy non-sequential format e.g. `II-{COHORT_CODE}-{CRYPTO_HEX_10}`), `certificate_id_suffix` (text indexed — deterministic trailing substring for cohort+suffix verification), `holder_name_snapshot` (text), `normalized_holder_name` (text indexed), `attendance_rate_snapshot` (numeric(6,2)), `eligibility_policy_snapshot` (jsonb), `status` (enum `ii_certificate_status`: `issued` | `revoked` | `superseded`), `superseded_by_id` (uuid nullable FK → `ii.certificates.id`), `issued_at` (timestamptz), `issued_by` (uuid nullable), `revoked_at` (timestamptz nullable), `revoked_by` (uuid nullable), `revocation_reason` (text nullable), `asset_public_id` (text), `media_asset_id` (uuid FK nullable), `created_at`, `updated_at`.
   - **Invariant:** Partial unique index `UNIQUE(cohort_id, registration_id) WHERE status = 'issued'` (allows formal superseding reissue where old record becomes `superseded` while retaining full audit trail).
4. **`ii.certificate_issuance_jobs`:**
   - `id` (uuid PK), `cohort_id` (uuid FK), `registration_id` (uuid FK), `certificate_id_fk` (uuid nullable), `status` (`queued` | `processing` | `completed` | `failed`), `attempt_count` (integer default 0), `last_error` (text nullable), `idempotency_key` (text UNIQUE — e.g. `cert:{cohortId}:{registrationId}:gen:{generationVersion}`), `triggered_by` (uuid nullable), `created_at`, `updated_at`, `completed_at`.
5. **RLS:**
   - Zero anonymous `SELECT` access on raw `ii.certificates` or `ii.certificate_issuance_jobs`. Public retrieval and verification run strictly through rate-limited server endpoints returning sanitized DTOs.

### 2.2 Certificate Generation & Issuance Workflow (`src/modules/certificates`)
1. **Eligibility Evaluation:** Runs Cohort Attendance eligibility check (`> 60%` across applicable non-cancelled sessions) and stores an immutable `ii.certificate_eligibility_snapshots` row so future attendance-policy edits never rewrite history.
2. **Issuance Modes (`cohort_configurations.certificate_issuance_mode`):**
   - `automatic`: Once cohort reaches completion/issuance condition and active template is published, eligible participants queue into `ii.certificate_issuance_jobs`.
   - `manual`: Admin reviews eligible/ineligible candidates in **Admin Module #7** and triggers selective or batch issuance.
3. **Retry-Safe Generation Worker:**
   - Step A (Short DB Transaction): Claim job (`status = 'processing'`), allocate high-entropy non-sequential `certificate_id` if not yet allocated.
   - Step B (External I/O Outside Transaction): Render personalized certificate onto immutable `certificate_template` artwork (PNG/PDF via server rendering or Cloudinary overlay pipeline) and upload to private/controlled Cloudinary folder (`ii/{env}/certificates/{cohortId}/{uuid}`).
   - Step C (Short DB Transaction): Commit `ii.certificates` (`issued`), mark job `completed`, write `ii.audit_logs`, and enqueue `ii.outbox_events` (`certificate.issued`) so Brevo emails the participant their **Unique Certificate ID** and `/get-certificate` retrieval link.

### 2.3 Public Participant Flows
1. **Get Certificate (`/get-certificate` & `/cohorts/[slug]/certificate`):**
   - Action button on `/cohorts/[slug]` only appears at/after `cohort_configurations.certificate_release_at` (independent of whether jobs ran earlier).
   - Form fields: **Full Name** + **Unique Certificate ID** (plus optional cohort selector if launched globally). Name-only retrieval is strictly rejected.
   - Normalized comparison against `holder_name_snapshot` + exact `certificate_id`. Rate-limited; returns **generic error copy** (`"We could not match a valid certificate with those details."`) without revealing whether an ID exists or if a holder name was wrong.
   - Valid match (`status === 'issued'`) returns a **short-lived signed download URL** or streams the file through an authenticated server route (`/api/public/certificates/download?token=...`) without exposing Cloudinary credentials.
2. **Verify Certificate (`/verify-certificate`):**
   - Tabbed public verification UI:
     - **Method A — Cohort + ID Suffix:** Select published cohort + enter certificate suffix (minimum suffix length enforced e.g. `>= 6` chars). Resolves **only if matching exactly 1 record** (if `0` or `>1` matches, return neutral not-found result—never return a list of candidates).
     - **Method B — Full Certificate ID:** Direct lookup on `certificate_id`.
   - **Output States:** Clearly renders visual verification cards for:
     - **Valid Certificate:** Holder name, Cohort title/edition, Issue date, Certificate status (`Issued / Valid`), and verified public metadata (zero emails, phones, scores, or internal UUIDs).
     - **Revoked Certificate:** Clearly states certificate was revoked (without exposing private disciplinary notes unless explicitly flagged public).
     - **Not Found / Invalid ID:** Generic unverified message.
   - Strictly rate-limited against enumeration attacks.

### 2.4 Admin Modules (#6 Studio, #7 Issuance, #8 Records)
- **#6 Certificate Studio:** Upload certificate template, configure normalized placement/font/alignment for Participant Name and Certificate ID, preview live sample render, publish immutable version.
- **#7 Certificate Issuance:** Trigger cohort eligibility evaluation, inspect eligible vs ineligible (`<=60%`) participants, queue/issue individually or in batch, inspect/retry failed `certificate_issuance_jobs`.
- **#8 Certificate Records:** Search issued/revoked/superseded records, view email delivery state, perform audited **Controlled Correction / Reissue** (creates corrected certificate & marks prior record `superseded` + emails updated ID), or **Revoke** with mandatory reason logged in `ii.audit_logs`.

---

## 4. Acceptance Criteria

1. Certificates cannot be retrieved by participant name alone; retrieval validates both normalized name and high-entropy `certificate_id`.
2. Re-running or retrying failed issuance jobs never produces duplicate active certificates for the same `(cohort_id, registration_id)`.
3. Cohort `Get Certificate` action remains hidden until `certificate_release_at`, even if certificates were already issued earlier.
4. Verification Method A (`Cohort + Suffix`) returns zero results when 0 or >= 2 records match; verification never exposes internal UUIDs or contact info.
5. Revoking a certificate immediately invalidates `/get-certificate` downloads and reflects `Revoked` on `/verify-certificate`.

---

## 5. Testing & Verification Requirements

- **Unit Tests:** Certificate ID entropy & uniqueness generator, name normalization matching, suffix collision ambiguity guard (`>1` matches → null), strict `>60%` eligibility snapshot locking.
- **Integration Tests:** Issuance idempotency (`certificate_issuance_jobs` unique key + `ii.certificates` partial unique index), retry after simulated Cloudinary failure, `/get-certificate` rate limit & generic error parity, `/verify-certificate` across `issued` / `revoked` / `superseded` / non-existent records.
- **E2E / UI Tests:** Mobile retrieval & download flow; public verification Method A & Method B cards across Dark and Light modes.

---

## 6. Post-Implementation Deliverable (Mandatory)

Upon completion, create `phase6 Implementation phase.md` at the repository root documenting what changed, why, certificate ID format, rendering architecture, reissue/revocation policies implemented, schema updates, and verification test logs.
