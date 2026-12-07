# Phase 7 Specification — Partnerships, Sponsors, Affiliates & Paystack Checkout

**File:** `phase7.md`  
**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Status:** Pending Phase 6  
**Depends On:** `phase1.md`, `phase2.md`, `phase5.md`, `product brief.md` (§14), `architecture-implementation.md` (§5.7, §7.4, §9.4, §11.5)  
**Implementation Report Required On Completion:** `phase7 Implementation phase.md` (repo root)

---

## 1. Objective

Replace the simple Phase 0 partnership inquiry form with the complete **Partner With Us** platform supporting **Partner**, **Sponsor**, and **Affiliate** applications across **Free**, **Monetary (Paystack)**, and **Asset-Based / In-Kind** contribution tracks—strictly decoupling payment settlement from editorial partnership approval/publication and preserving a provider-independent payment interface for future Flutterwave support.

---

## 2. Scope & Deliverables

### 2.1 Database Schema (`ii` Schema)
1. **Cohort Invitation Settings & Applications:**
   - `ii.cohort_invitation_settings`: `cohort_id` (uuid PK/FK → `ii.cohorts.id`), `committee_invite_link` (text nullable), `invite_instructions` (text nullable), `updated_by`, `updated_at`. *(Never exposed in public cohort queries.)*
   - `ii.partnership_applications`: `id` (uuid PK), `application_reference` (text UNIQUE), `organisation_id` (uuid FK → `ii.organisations.id`), `cohort_id` (uuid FK nullable → `ii.cohorts.id` — initially targeting published cohorts), `partnership_type` (enum `ii_partnership_type`: `partner` | `sponsor` | `affiliate`), `contribution_type` (enum `ii_contribution_type`: `free` | `monetary` | `in_kind`), `contact_name` (text), `contact_email` (text), `contact_phone` (text), `organisation_description` (text), `proposal` (jsonb structured proposal responses), `application_status` (enum `ii_partnership_application_status`: `submitted` | `pending_payment` | `payment_confirmed` | `pending_review` | `clarification_requested` | `approved` | `rejected` | `published` | `withdrawn` | `refunded_or_cancelled`), `committee_invite_status` (`not_sent` | `queued` | `sent` | `failed`), `committee_invite_sent_at` (timestamptz nullable), `submitted_at` (timestamptz), `reviewed_by` (uuid nullable), `reviewed_at` (timestamptz nullable), `created_at`, `updated_at`.
   - `ii.partnership_notes`: `id`, `application_id` (FK), `author_admin_id`, `note` (text), `created_at`. *(Internal admin notes, never public.)*
2. **Contributions & Decoupled Payments:**
   - `ii.partnership_contributions`: `id` (uuid PK), `application_id` (uuid FK UNIQUE), `contribution_type` (`free` | `monetary` | `in_kind`), `proposed_amount_minor` (bigint nullable — kobo/minor units), `currency` (text nullable default `"NGN"`), `minimum_at_submission_minor` (bigint nullable — snapshotted from cohort/platform setting at submit time), `in_kind_description` (text nullable), `assessment_status` (`pending` | `verified` | `declined`), `assessment_notes` (text nullable), `created_at`, `updated_at`.
   - `ii.partnership_payments`: `id` (uuid PK), `application_id` (uuid FK), `provider` (text — `"paystack"` initial), `provider_reference` (text UNIQUE), `amount_minor` (bigint), `currency` (text), `payment_status` (`initialized` | `pending` | `confirmed` | `failed` | `abandoned` | `refunded`), `initialization_payload_reference` (text nullable), `provider_event_reference` (text UNIQUE nullable), `verified_at` (timestamptz nullable), `raw_summary` (jsonb — scrubbed non-card summary), `created_at`, `updated_at`.
   - **Never** store card numbers, CVV, bank PINs, or payment authorization secrets.
3. **RLS:** Zero anonymous `SELECT` on `partnership_applications`, `partnership_contributions`, `partnership_payments`, `partnership_notes`, or `cohort_invitation_settings`.

### 2.2 Payment Provider Adapter & Paystack Integration (`src/shared/payments`)
- Define provider interface `PaymentProviderAdapter`:
  - `initializePayment(input)`
  - `verifyPayment(reference)`
  - `verifyWebhook(rawBody, headers)`
  - `normalizeProviderEvent(payload)`
- Implement `PaystackAdapter` (`PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_WEBHOOK_SECRET` validated server-side; Paystack documentation-verified `x-paystack-signature` HMAC SHA-512 verification against raw request body) so **Flutterwave** can plug into the same contract later without rewriting `src/modules/partnerships`.
- **Checkout & Webhook Safety:**
  1. Server validates cohort minimum monetary amount, creates `partnership_applications` (`pending_payment`) + `partnership_contributions` (snapshotting `minimum_at_submission_minor`) + `partnership_payments` (`initialized`) with unique `provider_reference`, initializes Paystack transaction server-side, and returns `authorization_url`.
  2. Browser return URL (`/partner-with-us/status?ref=...`) renders a safe **"Payment Processing / Awaiting Confirmation"** view—browser return **never** marks a payment confirmed.
  3. `/api/webhooks/paystack` verifies HMAC signature, runs server-side transaction verification (`verifyPayment`) checking exact `amount_minor`, `currency`, and `"success"` status, records `provider_webhook_events` idempotently (`provider_event_reference`), transitions `payment_status = 'confirmed'`, and atomically enqueues **Committee Invitation Email** + notification **only if** the cohort has a configured invite link (`outbox_events`).
  4. Confirmed payment **NEVER** sets `organisation.profile_status = 'published'` or auto-approves public display—admins still approve/publish public partner details separately.

### 2.3 Public Partner With Us Experience (`/partner-with-us`)
- Headline: *"Let's Build Something Meaningful Together."*
- **Progressive Multi-Step Form (Mobile-First):**
  - **Step 1 — Category & Cohort:** Choose `Partner`, `Sponsor`, or `Affiliate` + select published cohort.
  - **Step 2 — Organisation Details & Logo:** Official organisation name (reusing or creating `ii.organisations` draft safely without overwriting published org profiles), Cloudinary signed logo upload (`ii/{env}/organisations/...`), website & social links, contact person full name, official email, phone, organisation description.
  - **Step 3 — Contribution Arrangement (No Rigid Tiers):**
    - *Free Collaboration:* Why collaborate, intended value, expected outcomes, why free.
    - *Monetary Contribution:* Custom amount validated `>= configured minimum` (no fixed maximum) → transitions to Paystack checkout.
    - *Asset-Based / In-Kind Contribution:* Detailed description of venue/hall access, equipment, materials, or technical resources.
  - **Confirmation Screens:** Clear acknowledgment + outbox Brevo acknowledgement email (for free/in-kind: *"Pending Review"* + admin notification; for monetary: Paystack handoff / processing state).
- **Public Partner Showcase (on `/cohorts/[slug]`):** Displays **only** approved & published partner/sponsor/affiliate cards (`official_name`, logo, `category`, `approved_description`, `website_url`)—**monetary contribution amounts are strictly hidden from public DTOs/pages**.

### 2.4 Admin Module #10 — Partnership Management (`/admin`)
Gated by `partnerships.read`, `partnerships.review`, `partnerships.publish`, `partnerships.refund`:
- Filter/search by `partnership_type`, `cohort_id`, `contribution_type`, `application_status`, and `payment_status`.
- Inspect full application, uploaded organisation logo, in-kind proposal details, payment verification timeline, and committee invite status.
- Actions: Request Clarification, Approve (automatically dispatching committee invitation via outbox for `free`/`in_kind`), Reject, Update internal notes, Manually retry committee invite if needed, Approve & Publish organisation details to cohort (`cohort_organisations` order/category assignment).

---

## 4. Acceptance Criteria

1. Applicants can complete all 3 partnership categories and 3 contribution tracks smoothly on mobile (`360px`) in Dark & Light modes.
2. Monetary contributions below the cohort/platform minimum are rejected on the server; valid monetary amounts snapshot `minimum_at_submission_minor` at submission.
3. Paystack webhooks validate HMAC signatures, reject amount/currency mismatches, process duplicate webhook deliveries idempotently, and never rely on client redirect state.
4. Payment confirmation queues the cohort's configured committee invitation (never hardcoded) while leaving public partner publication under explicit admin approval.
5. Public pages **never** render payment records or financial contribution amounts.

---

## 5. Testing & Verification Requirements

- **Unit Tests:** Contribution minimum validator, payment state vs application state decoupling rules, Paystack webhook HMAC verification & payload normalization, public DTO serializer verification (confirming monetary fields stripped).
- **Integration Tests:** Full mocked Paystack flow (initialize → browser pending state → signed webhook → idempotent replay → outbox committee invitation); Free/In-Kind admin approval → committee invitation; audit logs recorded on all admin review/publish decisions.
- **E2E / UI Tests:** 3-step `/partner-with-us` wizard validation and submission across Dark/Light themes.

---

## 6. Post-Implementation Deliverable (Mandatory)

Upon completion, create `phase7 Implementation phase.md` at the repository root documenting what changed, why, Paystack adapter & webhook configuration, schema updates, decoupled state diagrams, refund/policy notes, and full verification output.
