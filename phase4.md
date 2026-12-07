# Phase 4 Specification — Self-Service Attendance Engine & >60% Eligibility

**File:** `phase4.md`  
**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Status:** Pending Phase 3  
**Depends On:** `phase1.md`, `phase2.md`, `phase3.md`, `product brief.md` (§9), `architecture-implementation.md` (§5.4, §9.2, §11.3)  
**Implementation Report Required On Completion:** `phase4 Implementation phase.md` (repo root)

---

## 1. Objective

Implement configurable per-cohort attendance sessions, self-service participant attendance marking backed by an **email one-time verification code safeguard** (preventing accidental or malicious marking on behalf of another registrant), duplicate-attendance prevention invariants, strict `> 60%` eligibility calculation, and **Admin Module #4 (Attendance Management)**.

---

## 2. Scope & Deliverables

### 2.1 Database Schema (`ii` Schema)
1. **`ii.attendance_sessions`:**
   - `id` (uuid PK), `cohort_id` (uuid FK → `ii.cohorts.id`), `name` (text — e.g., `"Day 1 — Opening Session"`), `session_date` (date), `opens_at` (timestamptz — UTC converted from cohort IANA timezone), `closes_at` (timestamptz), `late_cutoff_at` (timestamptz nullable), `status` (enum `ii_attendance_session_status`: `scheduled` | `open` | `closed` | `cancelled`), `is_applicable` (boolean default true — determines denominator inclusion), `display_order` (integer), `created_by`, `created_at`, `updated_at`.
   - Indexes: `(cohort_id, opens_at, closes_at, status)`.
2. **`ii.attendance_records`:**
   - `id` (uuid PK), `cohort_id` (uuid FK), `session_id` (uuid FK → `ii.attendance_sessions.id`), `registration_id` (uuid FK → `ii.registrations.id`), `marked_at` (timestamptz default now), `attendance_status` (enum `ii_attendance_status`: `present` | `late` | `excused`), `verification_method` (enum `ii_attendance_verification`: `email_otp` | `admin_override`), `override_by` (uuid nullable), `override_reason` (text nullable), `created_at`.
   - **Database Invariant:** `UNIQUE(session_id, registration_id)` preventing multiple attendance submissions for the same registration in one session.
3. **`ii.attendance_verification_challenges`:**
   - `id` (uuid PK), `cohort_id` (uuid FK), `session_id` (uuid FK), `registration_id` (uuid FK), `code_hash` (text NOT NULL — SHA-256/HMAC hash, **never plaintext**), `expires_at` (timestamptz), `attempt_count` (integer default 0), `max_attempts` (integer default 5), `resend_count` (integer default 0), `used_at` (timestamptz nullable), `request_ip_hash` (text nullable), `created_at`.
   - Index `(registration_id, session_id, expires_at)`.

### 2.2 Attendance Domain Logic (`src/modules/attendance`)
1. **Live Session Availability Resolver:**
   - Attendance action on `/cohorts/[slug]` **MUST NOT** appear before the cohort has started (`now >= cohort.starts_at` AND `cohort_configurations.attendance_enabled = true`).
   - Session openness is evaluated **server-side** using UTC timestamps (`status !== 'cancelled' && status !== 'closed' && now >= opens_at && now <= closes_at`). Never trust client clock or cached static page props.
2. **Safe Participant Search & Minimal-PII Disambiguation:**
   - Search query runs only when a session is open (`status = 'accepted'` registrations in that cohort).
   - Returns **minimally identifying matches only** (e.g., `displayName`, masked email hint like `j***@gmail.com`, and registration reference suffix) — **never** full emails, phone numbers, schools, or full registration payloads.
3. **Email OTP Verification Flow (`/api/public/attendance/*` or Server Actions):**
   - Step A (`requestVerificationCode`): Validates open session + registration belongs to cohort & is `accepted` + not already marked for `session_id`. Checks rate limits, generates short-lived 6-digit OTP (`10 min` TTL), stores hashed `code_hash`, and sends via Brevo immediately (high-priority transactional send — never logged in plaintext).
   - Step B (`submitAttendanceWithCode`): Inside a DB transaction, verifies un-expired single-use `code_hash` (`timingSafeEqual`), increments `attempt_count` on failure, locks challenge (`used_at = now()`), re-verifies session window (`now <= closes_at`), sets `attendance_status` (`present` vs `late` if `late_cutoff_at && now > late_cutoff_at`), and inserts `ii.attendance_records` guarded by `UNIQUE(session_id, registration_id)`.
4. **Eligibility Calculation (`> 60%` Strict Rule):**
   - `applicable_sessions` = non-cancelled sessions where `is_applicable = true` (and `opens_at <= now` or cohort policy-defined completed sessions).
   - `attended_count` counts `present`, plus `late`/`excused` according to validated `cohort_configurations.attendance_policy` (`lateCountsAsPresent: boolean`, `excusedCountsAsPresent: boolean`).
   - Compute exact percentage using decimal arithmetic (`attended_count * 100 / total_applicable_sessions`). **Threshold rule: `rate > 60` strictly** (`60.0%` is ineligible; `60.01%+` is eligible). Zero rounding prior to threshold evaluation.

### 2.3 Public Participant Attendance UX (`/cohorts/[slug]/attendance`)
- **When No Session Is Open:**
  - Displays a clean `.glass` architectural status notice stating the attendance sheet is currently closed, displaying official **WhatsApp number** and **Support Email** from `ii.site_settings`, and reminding participants that attendance contributes to certificate eligibility (`> 60%`).
- **When a Session Is Open:**
  - Step 1: Search registered name input (`.ii-input`) → minimal candidate cards (with disambiguation hint for duplicate names).
  - Step 2: Verification prompt confirming a 6-digit code was sent to their registered email + 6-digit OTP input + resend cooldown timer.
  - Step 3: Success state displaying exact required copy:
    > *"Thank you for attending! We hope you achieve something meaningful today."*

### 2.4 Admin Module #4 — Attendance Management (`/admin`)
Gated by `attendance.read`, `attendance.manage`, `attendance.override`:
- **Session Scheduler:** Add/edit/cancel cohort attendance sessions using cohort local date/time (`cohort.timezone` clearly displayed) with opening time, closing time (e.g., next-day 8:00 AM supported seamlessly), optional `late_cutoff_at`, and `is_applicable` flag.
- **Live Session Monitor:** View attendance rate per session, participant attendance status (`present` / `late` / `excused` / absent), and unrounded + display attendance percentage (`> 60%` eligibility indicator).
- **Audited Override Control:** Permitted admins (`attendance.override`) can manually mark/excuse attendance with a **mandatory reason** (`override_reason`), recorded in `ii.audit_logs`.

---

## 4. Acceptance Criteria

1. `Attendance` action does not render on `/cohorts/[slug]` before cohort start time.
2. Public attendance closes automatically at `closes_at` regardless of page reload, displaying configured support email & WhatsApp contacts.
3. Public search never leaks raw emails, phones, or non-matching participant lists; duplicate names are safely disambiguated without full PII exposure.
4. Attempting to mark attendance twice for the same `(session_id, registration_id)` fails cleanly at the DB constraint level without creating duplicate rows.
5. `attendanceRate = 60.0%` evaluates as **ineligible** while `> 60%` (e.g., `60.1%`, `66.67%`) evaluates as **eligible**; cancelled sessions never inflate the denominator.

---

## 5. Testing & Verification Requirements

- **Unit Tests:**
  - Strict `> 60%` boundary matrix (`59.99%` → false, `60.00%` → false, `60.01%` → true, `0/0` applicable sessions handling).
  - Cancelled session exclusion and `late`/`excused` policy flags.
  - Local timezone (`Africa/Lagos` + DST edge timezone) to UTC window conversion across overnight close times (e.g., `Day 1` closing `Day 2 08:00`).
- **Integration Tests:**
  - Full OTP challenge lifecycle: code hash storage, expiry rejection, max-attempts lockout, single-use replay rejection, duplicate `UNIQUE(session_id, registration_id)` rejection, rate-limit enforcement.
  - Admin override requiring `attendance.override` permission + non-empty reason + audit log entry.
- **E2E / UI Tests:**
  - Closed-sheet view (contacts visible), open-sheet name search → OTP → thank-you message on mobile `360px` in Dark & Light modes.

---

## 6. Post-Implementation Deliverable (Mandatory)

Upon completion, create `phase4 Implementation phase.md` at the repository root documenting what changed, why, schema additions (`ii.*`), OTP rate-limit/security parameters, eligibility math implementation, affected routes/modules, and full verification results.
