# Phase 8 Specification — Communications Engine, Outbox Worker, Brevo Webhooks & Audit Hardening

**File:** `phase8.md`  
**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Status:** Pending Phase 7  
**Depends On:** `phase1.md` – `phase7.md`, `product brief.md` (§15, §16.1, §19), `architecture-implementation.md` (§5.10, §5.12, §7.3, §7.5, §10, §11, §13)  
**Implementation Report Required On Completion:** `phase8 Implementation phase.md` (repo root)

---

## 1. Objective

Consolidate all transactional and cohort communications into an auditable **Brevo + Durable Outbox & Background Job Engine**, track real provider delivery states via Brevo webhooks, upgrade the admin Dashboard & Communications/Audit consoles (**Admin Modules #1, #12, #15**), and enforce platform-wide security, rate-limiting, and observability controls.

---

## 2. Scope & Deliverables

### 2.1 Database Schema (`ii` Schema)
1. **Communications & Webhook Telemetry:**
   - `ii.communication_templates`: `id` (uuid PK), `template_key` (text UNIQUE — e.g., `registration_received`, `registration_accepted`, `registration_rejected`, `cohort_announcement`, `attendance_otp`, `certificate_issued`, `partnership_received`, `payment_confirmed`, `committee_invitation`, `partnership_decision`), `name` (text), `channel` (`email`), `version` (integer), `subject_template` (text), `text_template` (text), `html_template` (text nullable), `allowed_variables` (jsonb string[]), `is_active` (boolean), `updated_by`, `created_at`, `updated_at`.
   - `ii.communication_campaigns`: `id` (uuid PK), `cohort_id` (uuid FK nullable), `audience_filter` (jsonb — cohort, registration status, or custom list), `template_id` (uuid FK nullable), `subject`, `body_text`, `body_html`, `total_recipients` (integer), `status` (`draft` | `queued` | `sending` | `completed` | `partial_failure`), `created_by`, `created_at`, `completed_at`.
   - `ii.communication_deliveries`: `id` (uuid PK), `campaign_id` (uuid FK nullable), `outbox_event_id` (uuid FK nullable), `event_key` (text), `cohort_id` (uuid FK nullable), `recipient_email` (text), `recipient_ref_type` (text — `registration` | `partnership_application` | `admin`), `recipient_ref_id` (uuid nullable), `provider` (text default `"brevo"`), `provider_message_id` (text indexed), `delivery_state` (enum `ii_comm_delivery_state`: `queued` | `accepted_by_provider` | `delivered` | `soft_bounced` | `hard_bounced` | `blocked` | `failed`), `attempt_count` (integer default 0), `last_error` (text nullable), `idempotency_key` (text UNIQUE), `sent_at` (timestamptz nullable), `delivered_at` (timestamptz nullable), `created_at`, `updated_at`.
   - `ii.provider_webhook_events`: `id` (uuid PK), `provider` (text — `"brevo"` | `"paystack"`), `provider_event_id` (text UNIQUE), `event_type` (text), `payload` (jsonb), `processed_at` (timestamptz nullable), `processing_error` (text nullable), `created_at`.
2. **Jobs & Outbox Hardening (Extending Phase 3 `ii.outbox_events`):**
   - `ii.background_jobs`: `id` (uuid PK), `job_type` (text), `payload_schema_version` (integer default 1), `payload` (jsonb), `idempotency_key` (text UNIQUE), `status` (`queued` | `processing` | `completed` | `failed` | `dead_letter`), `attempt_count` (integer default 0), `max_attempts` (integer default 5), `next_attempt_at` (timestamptz), `lease_owner` (text nullable), `lease_expires_at` (timestamptz nullable), `last_error_summary` (text nullable), `created_at`, `completed_at`.
   - `ii.job_attempts`: `id` (uuid PK), `job_id` (uuid FK → `ii.background_jobs.id`), `attempt_number` (integer), `started_at`, `finished_at`, `outcome` (`success` | `retryable_error` | `fatal_error`), `error_summary` (text nullable).

### 2.2 Durable Outbox Processor & Brevo Adapter (`src/shared/jobs`, `src/shared/email`, `src/modules/communications`)
- **Secured Worker Endpoint (`/api/jobs/process-outbox` + legacy `/api/cron/reminders` integration):**
  - Requires `Authorization: Bearer ${JOB_RUNNER_SECRET}` (or reconciled `CRON_SECRET`) verified with `crypto.timingSafeEqual`.
  - Atomically claims bounded batches of due `ii.outbox_events` / `ii.background_jobs` (`status IN ('pending','queued','failed') AND next_attempt_at <= now() AND (lease_expires_at IS NULL OR lease_expires_at < now())`) with lease timestamps so concurrent Cron runs never double-process a job.
  - Exponential backoff (`1m`, `5m`, `15m`, `60m`, `4h`) up to `max_attempts`, moving permanently failing jobs to `dead_letter` for Admin retry.
  - Preserves existing cohort reminder / follow-up scheduling (`scheduledEmailRules` semantics migrated cleanly to cohort-timezone-aware scheduled rules).
- **Brevo Transactional Adapter & Webhook (`/api/webhooks/brevo`):**
  - Strictly validates merge variables against `allowed_variables`, sanitizes HTML fragments, and preserves email-client-safe inline styling (`DEFAULT_HTML` rules per `design.md` §9).
  - Distinguishes `accepted_by_provider` (HTTP `201` from Brevo `/v3/smtp/email`) from confirmed `delivered` / `hard_bounced` / `blocked` updated via authenticated Brevo transactional webhook.
- **WhatsApp Channel Support:** Store & expose verified cohort WhatsApp links and official support number in `ii.site_settings` + `ii.cohort_configurations` cleanly, with an isolated `CommunicationChannelAdapter` interface ready if WhatsApp Business API is approved in a future release.

### 2.3 Security, Rate Limiting & Observability Hardening (`src/shared/rate-limit`, `src/shared/logging`)
- Enforce consistent rate limiting across all sensitive public endpoints (`/api/public/attendance/*`, `/api/public/certificates/*`, cohort registration, DP generation, partner submissions, auth login).
- Enforce Content Security Policy (`CSP`), `X-Frame-Options` / `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`, and request size caps in Next.js config/middleware.
- Implement structured JSON logging with `timestamp`, `severity`, `environment`, `correlation_id`, `module`, `action`, `safe_entity_ref`, `error_code`—explicitly scrubbing secrets, OTPs, and raw participant PII.

### 2.4 Admin Modules (#1 Dashboard, #12 Communications, #15 Audit Records)
- **#1 Dashboard:** Live operational health cards (active cohorts, pending registrations, pending partnership reviews, failed/dead-letter jobs, recent email delivery health) scoped to the admin's permissions.
- **#12 Communications:**
  - Manage reusable versioned templates with safe merge-variable preview.
  - Send cohort-targeted announcements or tutorial/learning-material updates (`cohort_id` + status filter) using the `.mail-composer-scope` editor.
  - Delivery log viewer showing `accepted` vs `delivered` vs `bounced` states, 1-click safe **Retry Failed Delivery**, and dead-letter job queue retry panel.
- **#15 Audit Records (`audit.read`):**
  - Append-only searchable table filtered by actor, action, entity type, correlation ID, and date range, inspecting sanitized change summaries.

---

## 4. Acceptance Criteria

1. Overlapping invocations of `/api/jobs/process-outbox` never send duplicate emails or double-execute jobs.
2. Brevo `201` responses set `accepted_by_provider`, while Brevo webhooks transition records accurately to `delivered` or `bounced`/`failed`.
3. Repeatedly failing background jobs transition to `dead_letter` with clear errors and can be manually retried by an authorized admin (`communications.send` / `settings.manage`).
4. Every admin action across cohorts, registrations, attendance overrides, certificates, partnerships, RBAC roles, and settings appears in the append-only `#15 Audit Records` module with zero leaked secrets or OTPs.
5. Security headers and rate limits are active and verified on all public endpoints.

---

## 5. Testing & Verification Requirements

- **Unit Tests:** Exponential backoff math, lease expiration recovery, Brevo webhook event normalization, log PII scrubber, CSP header builder.
- **Integration Tests:** Concurrent worker claim test (simulating parallel `/api/jobs/process-outbox` runs confirming single execution), Brevo webhook idempotency (`provider_event_id`), retry exhaustion → `dead_letter` → manual admin retry, rate-limiter 429 enforcement.
- **E2E / UI Tests:** Admin sends cohort communication → inspects delivery log; Admin searches Audit Records in Dark and Light modes.

---

## 6. Post-Implementation Deliverable (Mandatory)

Upon completion, create `phase8 Implementation phase.md` at the repository root documenting what changed, why, outbox/worker schedule configuration, Brevo webhook setup instructions, security header/rate-limit rules, audit coverage summary, and verification logs.
