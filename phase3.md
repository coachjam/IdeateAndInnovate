# Phase 3 Specification — Configurable Cohort Registration & Participant Management

**File:** `phase3.md`  
**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Status:** Pending Phase 2  
**Depends On:** `phase1.md`, `phase2.md`, `product brief.md` (§8), `architecture-implementation.md` (§5.3, §9.1, §11.2, §12)  
**Implementation Report Required On Completion:** `phase3 Implementation phase.md` (repo root)

---

## 1. Objective

Replace fixed registration-form assumptions with a per-cohort, versioned **Registration & Participant Domain** supporting custom fields, configurable **Automatic** vs **Manual** approval modes, duplicate-registration invariants, non-LMS participant records, atomic Brevo acknowledgement queueing, and full **Admin Module #3 (Registration Management)**.

---

## 2. Scope & Deliverables

### 2.1 Database Schema (`ii` Schema)
1. **Participants & Registrations:**
   - `ii.participants`: `id` (uuid PK), `full_name` (text), `normalized_name` (text indexed), `email` (text), `normalized_email` (text indexed), `phone` (text nullable), `normalized_phone` (text nullable), `location` (text nullable), `created_at`, `updated_at`. *(Not an account; grants no login access.)*
   - `ii.registrations`: `id` (uuid PK), `cohort_id` (uuid FK → `ii.cohorts.id`), `participant_id` (uuid FK → `ii.participants.id`), `form_version_id` (uuid FK → `ii.registration_form_versions.id`), `registration_reference` (text UNIQUE — high-readability unique code e.g. `II-REG-XXXXXX`), `status` (enum `ii_registration_status`: `pending` | `accepted` | `rejected` | `withdrawn` | `waitlisted`), `submitted_at` (timestamptz), `reviewed_at` (timestamptz nullable), `reviewed_by` (uuid nullable), `review_note` (text nullable), `source` (text default `"web"`), `consent_version` (text), `consent_accepted_at` (timestamptz), `created_at`, `updated_at`.
   - **Database Invariants:**
     - Partial unique index preventing duplicate active registrations for the same cohort and normalized email/participant: `UNIQUE(cohort_id, participant_id) WHERE status IN ('pending', 'accepted', 'waitlisted')` (plus normalized email lookup guard per cohort so one person cannot create duplicate active registrations under slightly different casing).
2. **Versioned Configurable Registration Forms:**
   - `ii.registration_form_versions`: `id` (uuid PK), `cohort_id` (uuid FK), `version_number` (integer), `status` (`draft` | `published` | `archived`), `published_at` (timestamptz nullable), `created_by`, `created_at`.
   - `ii.registration_form_fields`: `id` (uuid PK), `form_version_id` (uuid FK), `field_key` (text), `label` (text), `field_type` (enum `ii_form_field_type`: `text` | `textarea` | `email` | `phone` | `select` | `multiselect` | `checkbox` | `url` | `country`), `placeholder` (text nullable), `help_text` (text nullable), `options` (jsonb nullable), `is_required` (boolean), `validation_rules` (jsonb nullable), `display_order` (integer), `UNIQUE(form_version_id, field_key)`.
   - `ii.registration_answers`: `id` (uuid PK), `registration_id` (uuid FK), `form_version_id` (uuid FK), `field_key` (text), `value_text` (text nullable), `value_json` (jsonb nullable), `created_at`.
   - **Immutability Rule:** Once `registration_form_versions.status = 'published'` and has submissions, fields cannot be mutated in place; editing creates a new draft version (`version_number + 1`) and publishes it atomically so historical submissions remain interpretable.
3. **Outbox Event Bootstrap (shared with Phase 8):**
   - `ii.outbox_events`: `id` (uuid PK), `event_type` (text), `payload_version` (integer default 1), `payload` (jsonb), `idempotency_key` (text UNIQUE), `status` (`pending` | `processing` | `completed` | `failed` | `dead_letter`), `attempt_count` (integer default 0), `next_attempt_at` (timestamptz), `claimed_by` (text nullable), `claimed_at` (timestamptz nullable), `last_error` (text nullable), `created_at`, `completed_at`.
   - Commit the `ii.registrations` insert + `ii.outbox_events` (`registration.submitted` / `registration.accepted` / `registration.decision`) inside a **single database transaction** (`withTransaction`).

### 2.2 Registration Domain Logic (`src/modules/registrations`)
- **Dynamic Server Schema Builder:** Build runtime Zod validation dynamically from the cohort's active published `registration_form_fields` on every `POST`/Server Action submission (never trust client-only validation).
- **Eligibility & Window Guard:** Verify on the server that:
  1. Cohort is published (`upcoming` or `active`), not `completed` or `archived`.
  2. Current UTC time falls inside `[registration_opens_at, registration_closes_at]` (when configured) and `registration_enabled` is active.
- **Approval Mode Behaviour (`cohort_configurations.registration_mode`):**
  - `automatic`: Valid submission sets `status = 'accepted'`, generates `registration_reference`, and queues **Registration Confirmation** (with configured group/channel links where appropriate) via outbox/Brevo.
  - `manual`: Valid submission sets `status = 'pending'`, generates `registration_reference`, and queues **Registration Received / Pending Review** acknowledgement via outbox/Brevo.
- **Duplicate & Privacy Policy:**
  - Duplicate active email/phone for the same cohort returns a safe, clear user-facing validation error without leaking existing registration details of other people.
  - Withdrawn registrations preserve their database row (`status = 'withdrawn'`) for audit and history; they are never hard-deleted unless required by an audited data-deletion request.
- **Rate Limiting:** Protect public registration submission endpoint against spam/flooding.

### 2.3 Public Registration Experience
- Accessible directly from each cohort page (`/cohorts/[slug]` or `/cohorts/[slug]/register`) and linked cleanly from `/cohorts`.
- Renders only fields defined in the cohort's published form version plus required privacy/terms consent notice (`consent_version`).
- Displays clean confirmation screen showing `registration_reference`, approval state (`Accepted` vs `Pending Review`), and configured cohort communication links (only when accepted).
- Mobile-first form controls styled with `.ii-input`, `.ii-btn-primary`, Space Grotesk headings, JetBrains Mono inputs/labels, and zero capsule badges.

### 2.4 Admin Module #3 — Registration Management (`/admin`)
Gated by `registrations.read`, `registrations.review`, `registrations.export`:
- **Form Builder Tab (within Cohort Settings / Registration):** Create, reorder, configure required/optional custom fields per cohort; publish new immutable form versions; switch `Automatic` vs `Manual` registration mode.
- **Paginated Participant Directory:** Server-side pagination (`limit`/`cursor` or `page`), search by participant name/email/`registration_reference`, filter by cohort and status (`pending`, `accepted`, `rejected`, `waitlisted`, `withdrawn`).
- **Detail Drawer & Review Actions:** View dynamic `registration_answers`, participant metadata, consent version, status timeline; approve, reject (with optional reason), or waitlist pending registrations (triggering an atomic outbox email + audit log entry).
- **Safe CSV Export:** Permission-gated (`registrations.export`) export streaming core participant fields + dynamic form field columns for the selected cohort/filter, audited in `ii.audit_logs`.

---

## 4. Acceptance Criteria

1. Administrators can design cohort-specific registration forms and switch between `Automatic` (default) and `Manual` approval without code changes.
2. Editing a published form version that already has submissions creates a new immutable version without corrupting historical answers.
3. Duplicate active registration for the same participant and cohort is blocked at the database constraint level.
4. Valid submissions commit `ii.registrations`, `ii.registration_answers`, and `ii.outbox_events` atomically; immediate outbox trigger or worker sends the Brevo acknowledgement/confirmation.
5. Admin registrations table uses server-side pagination/filtering (never loading unbounded full tables to the client) and records audit entries for every review decision and CSV export.

---

## 5. Testing & Verification Requirements

- **Unit Tests:** Dynamic Zod validator builder across all `ii_form_field_type` variants, registration window & status gate checks, `automatic` vs `manual` transition rules, email/phone normalization.
- **Integration Tests:** Transaction atomicity (`registration` + `answers` + `outbox_event` rollback on failure), partial unique index blocking duplicate active registration while allowing registration in a second cohort, immutable form versioning when fields change after submission, RBAC protection on review & CSV export.
- **E2E / UI Tests:** Mobile-first cohort registration submission in Dark and Light themes; confirmation screen differentiation for automatic vs manual cohorts.

---

## 6. Post-Implementation Deliverable (Mandatory)

Upon completion, create `phase3 Implementation phase.md` at the repository root detailing what changed, why, schema additions (`ii.*`), form versioning implementation, outbox integration, admin tools added, and exact verification command outputs.
