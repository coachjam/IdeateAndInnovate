# Phase 9 Specification — Legacy Cutover, End-to-End QA & Production Release Readiness

**File:** `phase9.md`  
**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Status:** Pending Phase 8  
**Depends On:** `phase1.md` – `phase8.md`, `product brief.md` (§21, §23 Phase 7), `architecture-implementation.md` (§14, §15, §16, §19)  
**Implementation Report Required On Completion:** `phase9 Implementation phase.md` (repo root)

---

## 1. Objective

Safely reconcile or migrate any required historical records from legacy `public.*` structures into the `ii.*` schema, decommission superseded legacy endpoints/routes with clean HTTP redirects, execute the complete **Unit, Integration, Boundary, Security, Responsive, and End-to-End QA Suite**, and complete production release verification on Vercel + Supabase + Cloudinary + Brevo + Paystack.

---

## 2. Scope & Deliverables

### 2.1 Non-Destructive Legacy Inspection & Cutover (`architecture-implementation.md` §16)
1. **Inventory & Data Migration Scripts (`scripts/migrate-legacy-to-ii.ts`):**
   - Inspect existing production rows (if any) in legacy `public` tables: `programs`, `programWebinarDetails`, `speakers`, `programSpeakers`, `registrations`, `communityLinks`, `siteSettings`, `partnershipRequests`, `contactSubmissions`, `users`.
   - Provide idempotent, dry-run-capable migration scripts mapping verified legacy records into `ii.cohorts`, `ii.cohort_configurations`, `ii.people`, `ii.cohort_people`, `ii.participants`, `ii.registrations`, `ii.admin_profiles`, and `ii.site_settings` **without dropping legacy tables prematurely** (retain read-only safety backup window until post-launch sign-off).
2. **Route Transitions & SEO Continuity (`next.config.ts` / redirects / `app/sitemap.ts`):**
   - Clean `301`/`308` redirects or canonical aliases for legacy public paths:
     - `/programs` → `/cohorts`
     - `/programs/[slug]` → `/cohorts/[slug]`
     - `/partner` → `/partner-with-us`
     - `/register` → `/cohorts` (or active cohort registration selector)
   - Update `app/sitemap.ts` and `app/robots.ts` to index `/`, `/about`, `/cohorts`, `/cohorts/[slug]`, `/gallery`, `/partner-with-us`, `/community`, `/aurelith`, `/contact`, `/faqs`, `/get-dp`, `/get-certificate`, `/verify-certificate` dynamically from `ii.*` data while blocking `/admin`, `/auth`, `/api`.
3. **Codebase Cleanup:**
   - Remove deprecated tRPC procedures / `server/db.ts` legacy wrappers **only after** verifying 100% of admin and public callers use `src/modules/*` and tests pass cleanly.
   - Ensure zero references to legacy `THE NEXT MIND` naming or `public.*` write paths remain in active runtime code.

### 2.2 Comprehensive QA & Boundary Test Suite (`architecture-implementation.md` §14)
1. **End-to-End Critical Path Verification (`product brief.md` §21 Success Criteria 1–20):**
   - Public discovery: Homepage → About → Aurelith external link → Aurelian Community external pathway → Cohort Directory filters → Cohort detail page (empty sections suppressed).
   - Registration: Cohort form versioning → Automatic & Manual registration → duplicate rejection → Brevo acknowledgement/confirmation.
   - Attendance: Pre-start hidden → closed sheet contacts → open session name search (minimal PII) → email OTP challenge → attendance recorded → duplicate blocked → strict `>60%` boundary (`60.0%` ineligible vs `60.1%` eligible) & cancelled session exclusion.
   - Participant Media & Galleries: Mobile DP upload/generate/download/copy caption; Cohort gallery + Central Gallery (no duplicate Cloudinary assets); Faces of I&I multi-role person without card duplication.
   - Certificates: Studio setup → Automatic & Manual issuance → outbox Brevo ID email → `/get-certificate` (requires name + ID, generic error) → `/verify-certificate` (Method A suffix unambiguous single-match vs Method B full ID) → Revocation & superseding reissue.
   - Partnerships & Payments: 3-step Free, In-Kind, and Monetary (Paystack sandbox webhook + amount/signature check + decoupled approval/publication + committee invite dispatch).
   - Admin RBAC: Scoped manager permissions enforced on both UI & server; removal of permission mid-session blocks protected mutations immediately; Audit log records verified.
2. **Responsive & Theme Accessibility QA:**
   - Verify every public and admin route at `360px` (mobile), `768px` (tablet), and `1280px+` (desktop) in both **Dark Mode** and **Light Mode**.
   - Verify keyboard navigation (`Tab`, `Enter`, `Escape` on menus/dialogs), focus rings, unframed `<BrandLogo />` sizing, `<FloatingLogoBackground />` with `prefers-reduced-motion: reduce`, zero horizontal overflow, and zero decorative hero capsule badges.

### 2.3 Production Environment & Release Readiness Checklist
Verify every deployment gate prior to production launch:
1. Canonical `PUBLIC_APP_URL` / `NEXT_PUBLIC_APP_URL` set to verified production domain (zero `localhost` or preview links in emails/sitemaps/webhooks).
2. Verified official URLs configured in `ii.site_settings` for **Aurelith** and **Aurelian Community**, plus official support Email & WhatsApp.
3. All `ii.*` migrations applied to production Supabase with RLS enabled and verified (`anon` denied on all private tables); `schemaFilter: ["ii"]` confirmed protecting sibling Aurelith tables.
4. Provider production/live configuration verified:
   - **Cloudinary:** folder restrictions, upload size limits, signed flow active.
   - **Brevo:** verified sender domain/SPF/DKIM, active templates, transactional webhook pointed to `${PUBLIC_APP_URL}/api/webhooks/brevo`.
   - **Paystack:** live/test keys configured intentionally, webhook pointed to `${PUBLIC_APP_URL}/api/webhooks/paystack`, refund policy approved by product owner before accepting live monetary partnerships.
   - **Cron / Outbox:** Vercel Cron (`vercel.json`) or external scheduler calling `/api/jobs/process-outbox` authenticated with `JOB_RUNNER_SECRET` / `CRON_SECRET`.
5. Supabase automated backup schedule & documented rollback plan verified.

---

## 3. Acceptance Criteria

1. 100% of Product Brief v1.0 Success Criteria (§21 items 1–20) pass end-to-end verification in staging/preview.
2. Zero unresolved `P0`/`P1` security, data-leak, concurrency, or idempotency bugs across Attendance, Certificates, Partnerships/Paystack, and Admin RBAC.
3. Zero regressions or collisions inside the shared Supabase database (`public` or sibling Aurelith schemas verified intact).
4. `npm run check`, `npm run lint`, `npm test`, and `npm run build` pass with zero errors or warnings blocking production deployment.

---

## 4. Post-Implementation Deliverable (Mandatory)

Upon completion, create `phase9 Implementation phase.md` at the repository root documenting legacy migration results, retired routes/modules, full QA & boundary test evidence, responsive/theme audit results, production readiness checklist sign-off, and backup/rollback runbook.
