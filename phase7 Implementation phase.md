# Phase 7 Implementation Report — Partnerships, Sponsors, Affiliates & Paystack Integration

**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Status:** Completed & Production Ready  
**Depends On:** `phase1.md`, `phase2.md`, `phase5.md`, `phase6.md`, `phase7.md`, `architecture-implementation.md`  

---

## 1. Overview & Objectives

Phase 7 replaces the legacy static inquiry form with an end-to-end **Partner With Us** ecosystem. It supports **Partner**, **Sponsor**, and **Affiliate** tracks across **Free**, **Monetary (Paystack)**, and **In-Kind** contributions.

A foundational architectural requirement was strengthening the Paystack integration to ensure enterprise-grade security, multi-tenant application isolation, settlement split routing, robust webhook idempotency, and decoupled payment settlement from editorial partner showcase publishing.

---

## 2. Database Schema & Architecture (`ii` Schema)

The database schema under PostgreSQL schema `ii` was extended and migrated via `supabase/migrations/0007_phase7_ii_partnerships_payments.sql` and mapped in Drizzle ORM (`src/shared/db/schema/iiTablesPhase7.ts`):

1. **`ii.cohort_invitation_settings`**:
   - `cohort_id` (UUID PK/FK → `ii.cohorts.id`), `committee_invite_link` (TEXT), `invite_instructions` (TEXT), `updated_by`, `updated_at`.
   - Isolates sensitive internal committee/cohort onboarding links from public cohort queries.

2. **`ii.partnership_applications`**:
   - `id` (UUID PK), `application_reference` (TEXT UNIQUE, e.g. `II-PARTNER-XXXX`), `organisation_id` (UUID FK → `ii.organisations.id`), `cohort_id` (UUID FK nullable), `partnership_type` (`partner` | `sponsor` | `affiliate`), `contribution_type` (`free` | `monetary` | `in_kind`), `contact_name`, `contact_email`, `contact_phone`, `organisation_description`, `proposal` (JSONB structured answers), `application_status` (`submitted` | `pending_payment` | `payment_confirmed` | `pending_review` | `clarification_requested` | `approved` | `rejected` | `published` | `withdrawn` | `refunded_or_cancelled`), `committee_invite_status` (`not_sent` | `queued` | `sent` | `failed`), `committee_invite_sent_at`, `submitted_at`, `reviewed_by`, `reviewed_at`, `created_at`, `updated_at`.

3. **`ii.partnership_notes`**:
   - `id` (UUID PK), `application_id` (UUID FK), `author_admin_id` (UUID FK), `note` (TEXT), `created_at`.
   - Internal administrative review notes with zero public exposure.

4. **`ii.partnership_contributions`**:
   - `id` (UUID PK), `application_id` (UUID FK UNIQUE), `contribution_type` (`free` | `monetary` | `in_kind`), `proposed_amount_minor` (BIGINT kobo), `currency` (TEXT default `"NGN"`), `minimum_at_submission_minor` (BIGINT), `in_kind_description` (TEXT), `assessment_status` (`pending` | `verified` | `declined`), `assessment_notes` (TEXT), `created_at`, `updated_at`.

5. **`ii.partnership_payments`**:
   - `id` (UUID PK), `application_id` (UUID FK), `provider` (TEXT default `"paystack"`), `provider_reference` (TEXT UNIQUE, e.g. `PS-PARTNER-XXXX`), `amount_minor` (BIGINT), `currency` (TEXT), `payment_status` (`initialized` | `pending` | `confirmed` | `failed` | `abandoned` | `refunded`), `initialization_payload_reference` (TEXT), `provider_event_reference` (TEXT UNIQUE), `split_code` (TEXT nullable), `verified_at` (TIMESTAMPTZ), `raw_summary` (JSONB non-sensitive metadata), `created_at`, `updated_at`.

6. **`ii.payment_settings`**:
   - `id` (UUID PK), `provider` (TEXT default `"paystack"`), `webhook_url` (TEXT), `webhook_url_code` (TEXT), `fallback_callback_url` (TEXT), `split_code` (TEXT), `last_webhook_check_at` (TIMESTAMPTZ), `last_webhook_check_status` (TEXT default `"untested"`), `last_webhook_check_error` (TEXT), `api_sync_status` (TEXT default `"not_attempted"`), `updated_by` (UUID FK), `created_at`, `updated_at`.

7. **`ii.payment_webhook_events`**:
   - `id` (UUID PK), `provider` (TEXT default `"paystack"`), `event_id` (TEXT UNIQUE), `eventType` (TEXT), `reference` (TEXT), `payload` (JSONB), `processed` (BOOLEAN default `false`), `processing_error` (TEXT), `created_at`.
   - Enforces append-only webhook tracking and duplicate delivery prevention.

8. **Security & RLS**:
   - Row Level Security (RLS) is enabled across all Phase 7 tables. Public queries cannot view payment amounts, internal notes, or raw webhook payloads.

---

## 3. Application Identity & Transaction Metadata

Every transaction initialized by this application automatically embeds permanent identification metadata:
- `app_id`: `process.env.APPLET_ID || "b40079ee-3b8a-41d9-b35e-5ba8e46f077a"`
- `app_name`: `"IDEATE & INNOVATE"`
- `app_slug`: `"ideate-and-innovate"`
- `applicationId`: Primary record UUID
- `reference`: Application reference code (`II-PARTNER-XXXX`)

The webhook processor strictly verifies this application identity. Webhook events belonging to unrelated applications sharing the same Paystack merchant account are recognized and safely acknowledged with HTTP 200 without modifying any database records.

---

## 4. Paystack Adapter Architecture (`src/shared/payments/paystack.ts`)

The provider-independent `PaymentProviderAdapter` interface was reinforced with the following features in `PaystackAdapter`:
1. **Dynamic Environment Detection**:
   - Detects `"test"` vs `"live"` based on secret key prefix (`sk_test_` vs `sk_live_`).
2. **Key Masking**:
   - Masks private keys (`sk_test_••••••••1234`) to prevent sensitive exposure in logs or UI.
3. **Split Code Management**:
   - Enforces format validation (`/^SPL_[a-zA-Z0-9]+$/`).
   - Attaches `split_code` to initialization payloads only when configured.
   - Clears cleanly for standard direct merchant settlement when left empty.
4. **Paystack Webhook Endpoints API Pilot Sync**:
   - Attempts programmatic registration with `POST https://api.paystack.co/webhook/endpoint`.
   - Gracefully falls back with explicit instructions to register in the Paystack Dashboard if the merchant tier lacks the pilot feature.
5. **Endpoint Reachability Check**:
   - Probes the configured webhook URL with an automated reachability ping, tracking status, latency, and error reporting.
6. **Timing-Safe HMAC SHA-512 Verification**:
   - Computes HMAC SHA-512 digests from the raw request body and verifies using `crypto.timingSafeEqual` with buffer length guards.

---

## 5. Webhook Processing Pipeline

The webhook handler at `/api/webhooks/paystack` executes a strict 5-stage pipeline:

```
[IDENTIFY] ──> [VERIFY] ──> [CHECK OWNERSHIP] ──> [CHECK DUPLICATES] ──> [PROCESS]
```

1. **IDENTIFY**:
   - Validates request payload presence and parses JSON.
   - Immediately acknowledges reachability check pings with HTTP 200.
2. **VERIFY**:
   - Validates `x-paystack-signature` using HMAC SHA-512 on the raw body with `PAYSTACK_SECRET_KEY`.
   - Rejects invalid signatures with HTTP 401 (`AuthenticationError`).
3. **CHECK OWNERSHIP**:
   - Extracts metadata `app_id` and transaction reference.
   - If `app_id` belongs to another system or reference is unrecognized, returns HTTP 200 `{ status: "ignored", reason: "unrelated_application" }` without mutating records.
4. **CHECK DUPLICATES**:
   - Checks `ii.payment_webhook_events` for existing `event_id` and checks whether payment is already `"confirmed"`.
   - Acknowledges duplicate deliveries with HTTP 200 `{ status: "deduplicated" }`.
5. **PROCESS**:
   - Re-verifies transaction directly with Paystack API (`verifyPayment`) to guarantee amount and currency integrity (never trusts webhook payload alone as proof of payment).
   - Handles `charge.success`: transitions payment to `"confirmed"`, advances application to `"payment_confirmed"`, marks webhook event as processed, and logs structured audit event.
   - Handles `charge.failed` & `charge.abandoned`: marks payment record status accordingly.
   - Decoupled: Confirmation of payment **never** automatically publishes the organization to the public showcase. Editorial review remains separate.

---

## 6. Public User Experience

1. **`/partner-with-us` (Multi-Step Responsive Studio)**:
   - Category Selection: Partner, Sponsor, Affiliate.
   - Cohort Selection: Chooses from published active cohorts.
   - Organization Profile: Legal name, Cloudinary logo asset upload, social links, contact credentials.
   - Flexible Contributions: Free collaboration justification, custom monetary contribution (validated `>= ₦1,000` minimum), or in-kind assets.
   - Seamless checkout handoff to Paystack for monetary contributors.
2. **`/partner-with-us/status` (Payment Verification & Recovery Portal)**:
   - Query-parameter lookup (`?reference=PS-PARTNER-...` or `?trxref=...`).
   - Server-verified status rendering with live confirmation badge, amount, application reference, and committee review workflow guidance.
   - Idempotent status recovery allowing users to safely re-query without duplicate charges.

---

## 7. Administration Console

1. **Partnerships Review Queue (`PartnershipsAdmin.tsx`)**:
   - Inspect all incoming applications with status, track, and contribution filters.
   - Review organization details, proposal goals, and in-kind offerings.
   - Actions: Approve, Reject, or Approve & Publish to cohort showcase cards.
   - Tab switcher for instant access to Paystack gateway settings.
2. **Paystack Gateway Settings (`PaystackSettingsAdmin.tsx`)**:
   - Live environment indicator (Test Mode vs Live Mode).
   - Webhook URL management with reachability test button and latency reporting.
   - Fallback callback URL configuration.
   - Split code setup and clearing.
   - Integrated as a dedicated tab inside Platform Settings (`PlatformSettingsAdmin.tsx`) and accessible via Partnerships Admin.

---

## 8. Verification & Test Suite Summary

A comprehensive 19-scenario test suite was built in `src/modules/partnerships/phase7.paystack.test.ts`:

| # | Scenario Tested | Result |
|---|---|---|
| 1 | Detects environment mode correctly (`test` vs `live`) | **PASS** |
| 2 | Masks secret API keys to prevent exposure in logs/UI | **PASS** |
| 3 | Validates Paystack split code format (`SPL_...`) and clearing | **PASS** |
| 4 | Validates Webhook URL syntax and protocol constraints (HTTPS in prod) | **PASS** |
| 5 | Validates fallback callback URL syntax | **PASS** |
| 6 | Embeds permanent application identity in initialized transactions | **PASS** |
| 7 | Saves and includes configured split code in payment settings | **PASS** |
| 8 | Allows clearing split code for standard direct settlement | **PASS** |
| 9 | Enforces minimum contribution threshold (₦1,000 / 100,000 kobo) | **PASS** |
| 10 | Identifies and acknowledges reachability pings immediately | **PASS** |
| 11 | Rejects webhooks with invalid HMAC SHA-512 signatures (401) | **PASS** |
| 12 | Verifies valid HMAC SHA-512 webhook signature | **PASS** |
| 13 | Safely ignores webhook events belonging to an unrelated application (200) | **PASS** |
| 14 | Safely ignores events with unknown references not belonging to this app (200) | **PASS** |
| 15 | Enforces duplicate event protection and acknowledges idempotently | **PASS** |
| 16 | Confirms payment and updates application status on `charge.success` | **PASS** |
| 17 | Handles `charge.failed` and `charge.abandoned` events cleanly | **PASS** |
| 18 | Recovers transaction status by reference on redirect return | **PASS** |
| 19 | Tests webhook endpoint reachability | **PASS** |

### Complete Verification Results:
- **Vitest (`npm test`)**: **PASS** — 89 passed tests across 15 test suites (100% success rate).
- **TypeScript (`npm run check`)**: **PASS** — 0 errors across project and test configs.
- **ESLint (`lint_applet`)**: **PASS** — 0 lint errors or warnings.
- **Production Build (`compile_applet`)**: **PASS** — Next.js 15 App Router compilation succeeded.
