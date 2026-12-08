# IDEATE & INNOVATE (I&I)

**IDEATE & INNOVATE (I&I)** — organised by **Aurelith** — is an enterprise Next.js 15 App Router web platform for discovering cohorts, managing participant admissions, verifying session attendance, issuing verifiable certificates, generating personalized DP badges, orchestrating communications, and managing partnerships with Paystack payment settlement.

> **System & Architecture Documentation:**
> - Product requirements and v1.0 roadmap: [`product brief.md`](./product%20brief.md)
> - Technical architecture & Supabase domain specification: [`architecture-implementation.md`](./architecture-implementation.md)
> - Visual design system, icon-first UX rules, and dual-theme specification: [`design.md`](./design.md)
> - Scheduled reminder & follow-up runner guide: [`SCHEDULING.md`](./SCHEDULING.md)
> - Phase-by-phase implementation logs: [`phase1 Implementation phase.md`](./phase1%20Implementation%20phase.md) through [`phase7 Implementation phase.md`](./phase7%20Implementation%20phase.md)

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, React Server Components, Route Handlers) & React 19
- **Styling & Animation:** Tailwind CSS v4, Lucide React icons, Space Grotesk / JetBrains Mono / Sora typography, `motion/react`, dual Light & Dark theme support
- **API & Data Layer:** tRPC v11 (`/api/trpc/[trpc]`), Native Next.js Route Handlers (`app/api/*`), Drizzle ORM, PostgreSQL (`postgres` client, Supabase Supavisor transaction pooler on port `6543`)
- **Database Isolation:** Dedicated `ii.*` PostgreSQL schema for all modern domain tables (Phases 1–7) alongside legacy bridge tables in `public.*`
- **Media Infrastructure:** Cloudinary REST API & signed client uploads (`src/shared/media/cloudinary.ts`) for cohort galleries, speaker photos, organization logos, and DP Studio frames; Supabase Storage (`email-media` bucket) for email asset hosting
- **Payment Gateway:** Paystack Checkout (`src/shared/payments/paystack.ts`), Transaction Splits (`split_code`), 5-stage webhook pipeline (`IDENTIFY -> VERIFY -> CHECK OWNERSHIP -> CHECK DUPLICATES -> PROCESS`), and real-time status recovery
- **Email & Communications:** Brevo Transactional Email REST API (`server/email.ts`), interactive Mail Composer with HTML/WYSIWYG views, merge tags, and Vercel Cron (`/api/cron/reminders`)
- **Testing & Verification:** Vitest (89 unit/integration tests), TypeScript (`tsc --noEmit`), ESLint (`eslint-config-next`)

---

## Application Route Index

### 1. Public Visitor & Participant Routes

| Route | Purpose |
| --- | --- |
| `/` | Public homepage featuring active cohort spotlight, participant metrics, community links, and partner CTAs |
| `/about` | Mission, history, and Aurelith governance overview |
| `/aurelith` | Aurelith parent organization profile and ecosystem links |
| `/cohorts` | Modern cohort directory (v2) with track filtering, schedule preview, and enrollment status |
| `/cohorts/[slug]` | Individual cohort portal with live schedule, speaker showcase, media gallery, partner showcase, and registration CTA |
| `/cohorts/[slug]/register` | Dedicated participant registration form with custom cohort questions |
| `/cohorts/[slug]/dp` | Live DP Studio generator for personalized participant badges and social sharing |
| `/cohorts/[slug]/attendance` | Participant attendance check-in portal with time-bounded validation codes |
| `/cohorts/[slug]/certificate` | Cohort-specific participant certificate retrieval and download |
| `/programs` & `/programs/[slug]` | Legacy programs directory and detail pages (backward-compatible) |
| `/register` | Global participant registration flow |
| `/partner-with-us` | Phase 7 multi-step Partner, Sponsor, and Affiliate application wizard across Free, Monetary, and In-Kind tracks |
| `/partner-with-us/status` | Real-time Paystack transaction verification, status check, and recovery portal |
| `/partner` | Legacy partnership inquiry form (backward-compatible) |
| `/gallery` | Central cohort media, event photography, and community highlights archive |
| `/get-certificate` | Central credential retrieval portal by student email or registration reference |
| `/verify-certificate` | Tamper-evident public certificate verification console by unique certificate code |
| `/community` | Community channels, WhatsApp groups, and resource links |
| `/contact` | General inquiries and contact message dispatch |
| `/faqs` | Central Frequently Asked Questions knowledge base |
| `/legal/privacy` & `/legal/terms` | Legal policies and terms of service |

### 2. Authentication & Administration Routes

| Route | Purpose |
| --- | --- |
| `/auth` | Administrator sign-in or initial Super Administrator bootstrap setup when `users` is empty |
| `/auth/signup/[token]` | Invited administrator onboarding via single-use cryptographically signed token |
| `/admin` | Main administrative control center (tabbed, role-gated workspace) |
| `/admin/invite/[token]` | Legacy admin invite acceptance route |

---

## Administration Console Modules (`/admin`)

The administration console provides a unified, responsive interface secured by role-based access control (RBAC):

1. **Dashboard:** Registration counts, demographic distributions, review pipeline stats, and operational overview.
2. **Registrations (v2 & Legacy):** Queue inspection, participant review (Accept/Reject), and CSV data exports.
3. **Cohorts (v2 & Legacy):** Comprehensive cohort management, syllabus configuration, speaker mapping, and lifecycle publishing.
4. **Attendance:** Live session attendance tracker, session check-in codes, QR codes, and manual attendance overrides.
5. **DP Studio:** Cohort badge/frame management, placement coordinates, asset uploads, and participant DP generation monitoring.
6. **Certificates:** Participant certificate design studio, bulk issuance, verification registry, and revocation controls.
7. **Faces of I&I:** Speaker, mentor, and leadership directory curation.
8. **Gallery:** Central media curation, Cloudinary uploads, and cohort visual archives.
9. **Site Content:** FAQs management, platform metadata, and community link curation.
10. **Inbox & Partnerships:** Incoming partnership requests, proposal inspection, and cohort showcase publishing.
11. **Communications:** Central email center, sender settings, acceptance templates, broadcast composer, and delivery logs.
12. **Platform Settings:**
    - **General Platform Defaults:** Global support email, WhatsApp channels, and financial contribution thresholds.
    - **Paystack & Gateway Settings:** Live environment mode (`test` vs `live`), webhook URL configuration, automated endpoint reachability testing, revenue split codes (`SPL_...`), and fallback redirect URLs.
13. **Manage Admins:** RBAC administrative profiles, role management (8 standard roles), permission catalogs (25 permissions), and invite generation.
14. **Legacy Invites:** Legacy token generation and invitation status overview.
15. **Audit Records:** Append-only, tamper-evident audit logging for administrative accountability.
16. **Notifications:** Real-time administrative alerts and desktop notification integration.
17. **Account:** Individual administrator profile and credential settings.

---

## Authentication & RBAC Architecture

The platform supports a dual-layer authentication model:

- **Supabase Auth:** Primary authentication engine for administrators via Supabase session cookies.
- **Legacy Session Bridge:** Scrypt password hashing paired with signed HTTP-only JWT cookies (`JWT_SECRET`) for backward compatibility with legacy administration users.
- **Role-Based Access Control (RBAC):**
  - Standard Roles: `super_admin`, `cohort_manager`, `registration_manager`, `attendance_manager`, `certificate_manager`, `partnership_manager`, `gallery_manager`, `communications_manager`.
  - 25 Fine-Grained Permissions: Gating specific operations (e.g., `cohorts.create`, `dp.manage`, `certificates.issue`, `partnerships.publish`, `settings.manage`).
  - First-Admin Bootstrap: If the `users` table is empty, `/auth` allows creating the initial Super Administrator (optionally protected by `BOOTSTRAP_ADMIN_TOKEN`).

---

## Paystack Payment Integration

- **Permanent Application Identity:** Every initiated transaction embeds `app_id` (`b40079ee-3b8a-41d9-b35e-5ba8e46f077a`), `app_name` (`IDEATE & INNOVATE`), and `app_slug`.
- **Revenue Splits:** Supports optional Paystack Split Codes (`SPL_...`). When cleared, transactions settle directly to the main merchant account.
- **Webhook Pipeline:**
  1. *Identify:* Accepts POST requests and recognizes reachability pings.
  2. *Verify:* Validates `x-paystack-signature` using HMAC SHA-512 against the raw body with `PAYSTACK_SECRET_KEY`.
  3. *Check Ownership:* Verifies `app_id` in metadata. Safely acknowledges foreign application events with HTTP 200 without touching database records.
  4. *Check Duplicates:* Deduplicates using `ii.payment_webhook_events` to prevent double processing.
  5. *Process:* Verifies transaction status and amount with Paystack verification API before confirming payment in the database.
- **Decoupled Architecture:** Payment confirmation **never** automatically publishes an organization to the public showcase. Editorial review and publishing remain under explicit administrator control.
- **Payment Recovery:** Public `/partner-with-us/status` portal verifies transaction references with Paystack to recover status if redirect parameters or webhooks are delayed.

---

## Environment Configuration

Configure variables in your environment or `.env.local` (never commit secrets):

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL / Supabase connection string (use Transaction Pooler port `6543` in serverless) |
| `POSTGRES_URL` | Fallback connection string provided by Vercel–Supabase integration |
| `ALLOW_MEMORY_DB` | Set to `"true"` in development/test to enable the ephemeral in-memory database fallback when no live database is connected |
| `JWT_SECRET` | Secret key used for signing administrative session tokens (`>= 16` chars) |
| `BOOTSTRAP_ADMIN_TOKEN` | Optional secret token required to create the first administrator |
| `PUBLIC_APP_URL` | Canonical public origin (e.g., `https://ideateandinnovate.org`) |
| `NEXT_PUBLIC_APP_URL` | Client-accessible canonical URL fallback |
| `CRON_SECRET` | Bearer authorization token for `/api/cron/reminders` |
| `JOB_RUNNER_SECRET` | Shared secret authorizing asynchronous background job processing |
| `BREVO_API_KEY` | Server-side API key for Brevo transactional and announcement emails |
| `SUPABASE_URL` | Supabase project URL for Storage REST and Supabase Auth |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role secret key (server-side only) |
| `NEXT_PUBLIC_SUPABASE_URL` | Public Supabase project URL for browser client |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase anonymous API key for browser client |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account cloud name for media assets |
| `CLOUDINARY_API_KEY` | Cloudinary API key for generating signed uploads |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret (server-side only) |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Client-accessible Cloudinary cloud name |
| `PAYSTACK_SECRET_KEY` | Paystack secret key (`sk_test_...` or `sk_live_...`) for payment processing |
| `PAYSTACK_PUBLIC_KEY` | Paystack public key (`pk_test_...` or `pk_live_...`) |
| `APPLET_ID` | Permanent application identifier (`b40079ee-3b8a-41d9-b35e-5ba8e46f077a`) |

---

## Local Development & Quality Verification

Install dependencies and start the local development server:

```bash
npm install
npm run dev
```

Run test and verification suites:

```bash
npm run check   # TypeScript type checks across app and test suites
npm run lint    # ESLint static code analysis
npm test        # Vitest suite (89 passing tests across 15 suites)
npm run build   # Next.js 15 production build
```

---

## Database Management & Schema Isolation

The repository uses Drizzle ORM. Migration files are stored under `supabase/migrations/`:

- `0001_phase1_ii_core.sql`: Base `ii` schema, RBAC, audit logs, and settings
- `0002_phase2_ii_cohorts_faces_content.sql`: Cohorts, people, organisations, and FAQs
- `0003_phase3_ii_registrations.sql`: Dynamic registration questions and submissions
- `0004_phase4_ii_attendance_certificates.sql`: Attendance check-ins, QR codes, and certificates
- `0005_phase5_ii_media_dp_gallery.sql`: Cloudinary assets, DP studio frames, and gallery items
- `0006_phase6_ii_communications_outbox.sql`: Communications, templates, and outbox events
- `0007_phase7_ii_partnerships_payments.sql`: Partnerships, Paystack settings, and webhook events

> **Important — Shared Supabase Environment Safety:**  
> All modern tables reside exclusively within the dedicated `ii` PostgreSQL schema. Never execute destructive DDL (`DROP SCHEMA public CASCADE`, `drizzle-kit push` without schema filtering) against the shared database to avoid affecting sibling applications in the Aurelith ecosystem.

---

## License & Ownership

Copyright © 2026 **Aurelith**. All rights reserved. IDEATE & INNOVATE is an initiative organised by Aurelith.
