# Phase 2 Implementation Report — IDEATE & INNOVATE Identity & Brand Migration

**Project:** IDEATE & INNOVATE (organised by Aurelith)  
**Repository:** `coachjam/IdeateAndInnovate`  
**Phase:** 2 of 4 — Identity & Brand Migration  
**Specification:** `/phase2.md` (baseline discovery: `/identity-audit.md`)  
**Status:** Complete — Stopped at Phase 2 boundary

---

## 1. Summary of Changes

Phase 2 migrated the active website, metadata, public navigation, cohort directory, registration experience, admin interface, email templates/branding defaults, documentation, and unit tests from the former **THE NEXT MIND** identity to the permanent **IDEATE & INNOVATE** (`I&I`) platform identity, organised by **Aurelith**.

All changes were strictly scoped to identity, public `Cohorts` terminology, typography (`Space Grotesk`, `JetBrains Mono`, `Sora`), safe domain fallback configuration, and unused asset removal—preserving the Phase 1 native Next.js App Router architecture, routes, tRPC/API contracts, PostgreSQL/Drizzle schema, and email delivery behaviour.

---

## 2. Files Created, Modified, and Removed

### Created
- `/phase2-implementation-report.md` — This Phase 2 implementation report.

### Removed
- `/client/src/assets/next-mind-brand.jpeg` — Legacy yellow/silver `NEXT MIND` emblem image removed after confirming **0 references** across source code, CSS, metadata, build files, and docs.

### Modified
- **Environment & Domain Config:**
  - `/server/_core/env.ts`
  - `/.env.example`
  - `/package.json`
- **Metadata, SEO & App Router Pages:**
  - `/server/seo.ts`
  - `/app/layout.tsx`
  - `/app/globals.css`
  - `/app/page.tsx`
  - `/app/partner/page.tsx`
  - `/app/programs/[slug]/page.tsx`
- **Public Components, Contexts & Utilities:**
  - `/client/src/components/BrandLogo.tsx`
  - `/client/src/components/programs/SiteHeader.tsx`
  - `/client/src/components/programs/SiteHeaderClient.tsx`
  - `/client/src/components/programs/ShareSiteButton.tsx`
  - `/client/src/components/programs/RegistrationSuccess.tsx`
  - `/client/src/components/programs/SelectionBar.tsx`
  - `/client/src/components/programs/format.ts`
  - `/client/src/lib/share.ts`
  - `/client/src/lib/csv.ts`
  - `/client/src/contexts/ThemeContext.tsx`
  - `/client/src/contexts/ProgramSelection.tsx`
- **Public & Auth Pages:**
  - `/client/src/pages/Programs.tsx`
  - `/client/src/pages/Register.tsx`
  - `/client/src/pages/Auth.tsx`
  - `/client/src/components/admin/AdminAccessGate.tsx`
  - `/client/src/components/admin/AdminInviteClient.tsx`
- **Admin Console & Mail Composer:**
  - `/client/src/pages/Admin.tsx`
  - `/client/src/pages/admin/ProgramOverview.tsx`
  - `/client/src/pages/admin/ProgramsAdmin.tsx`
  - `/client/src/pages/admin/SiteAdmin.tsx`
  - `/client/src/pages/admin/SpeakersAdmin.tsx`
  - `/client/src/pages/admin/RemindersAdmin.tsx`
  - `/client/src/pages/admin/InboxAdmin.tsx`
  - `/client/src/components/mail-composer/useAdminMail.tsx`
  - `/client/src/components/mail-composer/email.ts`
- **Server, Seed Defaults, SQL & Tests:**
  - `/server/email.ts`
  - `/server/programs.ts`
  - `/server/routers.ts`
  - `/server/scheduled.ts`
  - `/server/db.ts`
  - `/server/seo.test.ts`
  - `/server/programs.test.ts`
  - `/drizzle/schema.ts` (comment only)
  - `/drizzle/seed_first_webinar.sql`
  - `/supabase/schema.sql`
- **Documentation:**
  - `/README.md`
  - `/design.md`
  - `/SCHEDULING.md`

---

## 3. Identity References Migrated

- **Platform Name:** All user-facing instances of `THE NEXT MIND` / `NEXT MIND` / `THE NEXT MIND — AI FOR STUDENTS` across layout metadata, SEO helpers, header/footer lockups, share text, auth screens, admin lockups, email templates, and tests were migrated to **IDEATE & INNOVATE**.
- **Organiser Attribution:** Former organiser references (`Coach Jam Digital Solutions` and `JAM TO THE WORLD`) in email defaults (`server/email.ts`), registration confirmation copy (`server/programs.ts`), SEO JSON-LD (`server/seo.ts`), homepage subtitle (`app/page.tsx`), and footer (`SiteHeader.tsx`) were migrated to **Aurelith** (`Organised by Aurelith`).
- **Individual Attribution Preserved:** Speaker attribution `Coach Jam` (`The AI User` in `server/db.ts:155` and `drizzle/seed_first_webinar.sql:20,26`) was intentionally preserved per §2.3 of `phase2.md`.
- **Package Name:** `package.json` `"name"` updated from `"the-next-mind"` to `"ideate-and-innovate"`.

---

## 4. Public Terminology Changes (`Programs` → `Cohorts`)

All public-facing labels referring to platform editions were updated to **Cohorts** / **Cohort**:
- Header & footer navigation label: `Programs` → `Cohorts` (pointing to existing `/programs` route).
- Homepage hero CTA, featured label, section links, and empty states (`Explore Cohorts`, `Featured cohort`, `View all cohorts →`).
- Directory page (`client/src/pages/Programs.tsx`) heading, description, closed/error messages, and metadata (`Cohorts — IDEATE & INNOVATE`).
- Cohort detail breadcrumb & action (`← All cohorts`, `Select this cohort...`, `Cohort not found`).
- Selection bar (`1 cohort selected`, `cohort(s)`), registration step copy (`Choose cohort(s)`, `Browse cohorts`), and success screen (`Browse more cohorts`).
- Admin UI labels (`Cohorts` sidebar item, `ProgramOverview` cards, `ProgramsAdmin` headings/buttons/empty states, `SiteAdmin` descriptions, `SpeakersAdmin` descriptions, `RemindersAdmin` descriptions, `Requests` cohort filter & column header, CSV export header `"Cohort"`, and user-facing `server/programs.ts` / `server/routers.ts` messages).
- Existing routes (`/programs`, `/programs/[slug]`) were kept intact; `Register.tsx` accepts both `?cohort=` and legacy `?program=` query params.

---

## 5. Typography and Asset Changes

### Typography System
- Configured `Space_Grotesk` (`--font-space-grotesk`, weights 500/600/700), `JetBrains_Mono` (`--font-jetbrains-mono`, weights 400/500/600/700), and `Sora` (`--font-sora`, weights 500/600/700) via `next/font/google` in `/app/layout.tsx`, attaching font variable classes directly to `<html>`.
- Removed the external Google Fonts `@import` from `/app/globals.css` (preventing duplicate font loading).
- Registered semantic Tailwind v4 `@theme inline` tokens (`--font-display`, `--font-sans`, `--font-mono`, `--font-cta`) in `/app/globals.css` and applied:
  - **Space Grotesk:** headings (`h1`–`h6`), display classes (`.font-display`, `.ii-heading`), and brand lockup (`.ii-brand-text`).
  - **JetBrains Mono:** `body` copy and form inputs (`input`, `select`, `textarea` inherit cleanly).
  - **Sora:** `button`, `[type="button"]`, `[type="submit"]`, `[type="reset"]`, `.ii-btn-primary`, `.ii-btn-secondary`, `.ii-btn-cta`, and `.font-cta`.
- Applied mobile horizontal overflow guards across `SiteHeaderClient.tsx` (`text-[11px] tracking-[.1em] sm:text-sm sm:tracking-[.2em] truncate`, `whitespace-nowrap` nav links) and `Admin.tsx` tables (`overflow-x-auto`, `min-w-0`, `break-all`) so wider `JetBrains Mono` glyphs do not clip or overflow on narrow mobile screens.
- Preserved email-client-safe `Arial, Helvetica, sans-serif` stacks in outbound transactional HTML emails and kept `.mail-composer-scope` editor styling isolated.

### Brand Assets
- Verified `/public/logo.png`, `/public/favicon.png`, and `/public/preview.png` directly—all three already represent the approved **IDEATE & INNOVATE** / **Aurelith** visual identity and remain untouched.
- Confirmed zero references to `/client/src/assets/next-mind-brand.jpeg` across the repository and deleted the unused legacy file.

---

## 6. Metadata, Domain Changes & Unresolved Domain Configuration

- Updated `app/layout.tsx`, `server/seo.ts`, and `app/page.tsx` metadata (`title`, `description`, `keywords`, `authors: [{ name: "Aurelith" }]`, `openGraph`, `twitter`, and Event JSON-LD `organizer.name: "Aurelith"`).
- Fixed `server/seo.ts` `og:site_name` attribute escaping (`esc(SITE_NAME)` → `IDEATE &amp; INNOVATE`).
- Removed all hardcoded references to `https://the-next-minds.vercel.app`:
  - `/server/_core/env.ts`: `ENV.publicAppUrl` resolves `process.env.PUBLIC_APP_URL || process.env.NEXT_PUBLIC_APP_URL` first, then falls back cleanly to `https://${VERCEL_PROJECT_PRODUCTION_URL}`, `https://${VERCEL_URL}`, or `"http://localhost:3000"`.
  - `/.env.example`: Documented `PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_URL`.
  - `/client/src/components/mail-composer/email.ts`: Cleared `DEFAULT_HERO_IMAGE_URL` (`''`) so no unconfirmed domain or legacy domain is emitted when `NEXT_PUBLIC_APP_URL` is unset; `/client/src/components/mail-composer/useAdminMail.tsx` supplies `heroImageUrl` automatically if `NEXT_PUBLIC_APP_URL` is set.
- **Unresolved Production Domain:** No production custom domain was invented or hardcoded. Once confirmed, set both `PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_URL` in the deployment environment (e.g., `https://<confirmed-domain>`) so canonical metadata, sitemaps, and email image URLs resolve to the final canonical origin.

---

## 7. Email Changes & Persisted-Content Risks

### Source Defaults Updated
- `/server/email.ts`: Updated `DEFAULT_SUBJECT`, `DEFAULT_BODY`, and `DEFAULT_HTML` (`alt` text) to **IDEATE & INNOVATE** and **Aurelith**.
- `/server/programs.ts`: Updated `buildConfirmationEmail` subjects, cohort labels, and sign-off to **IDEATE & INNOVATE** and **Aurelith**.
- `/server/routers.ts`: Updated `sendTestEmail` subject/body/HTML to **IDEATE & INNOVATE**.
- `/server/scheduled.ts`: Updated rule descriptions (`before/after the cohort ...`), follow-up link label (`Cohort page:`), and inline link colour (`#f6cf64` → `#CEDAFF`) while keeping all `{{program*}}` merge tokens intact.
- `/client/src/pages/admin/RemindersAdmin.tsx` & `InboxAdmin.tsx`: Updated default reminder/follow-up sign-offs and inbox reply templates to **IDEATE & INNOVATE**.
- `/client/src/components/mail-composer/useAdminMail.tsx` & `email.ts`: Updated `EMAIL_BRANDING`, fallbacks (`IDEATE & INNOVATE` / `Organised by Aurelith`), and attachment link tint (`#CEDAFF`).
- `/supabase/schema.sql` & `/drizzle/seed_first_webinar.sql`: Updated seed inserts for fresh environments.

### Persisted Database Records Risk & Non-Destructive Update Plan
Changing code defaults does **not** automatically overwrite existing rows already stored in a live PostgreSQL/Supabase database:
- **`emailTemplates`** (`ACCEPTANCE` / `GENERAL` rows saved prior to Phase 2 may still contain `THE NEXT MIND`, `Coach Jam Digital Solutions`, `JAM TO THE WORLD`, or `the-next-minds.vercel.app`).
- **`scheduledEmailRules`** (existing reminder/follow-up rows may still end with `THE NEXT MIND`).
- **`communityLinks`** (`whatsapp-group` row may still have label `NEXT MIND WhatsApp Community`).
- **`siteSettings`** (`heroHeadline`, `heroSubheadline`, `aboutShortText` if customised in Admin may reflect old copy).
- **`emailConfig`** (`senderName`, `senderEmail`, `replyTo` must be verified in Admin or DB for Aurelith / I&I sender branding).

#### Non-Destructive Owner-Approved SQL Update Plan (Inspect First, Do Not Run Blindly)
1. Inspect current persisted rows before making changes:
   ```sql
   SELECT id, category, subject, left(body, 120) AS body_preview FROM "emailTemplates";
   SELECT id, kind, label, subject, right(body, 80) AS body_tail FROM "scheduledEmailRules";
   SELECT id, key, label, platform, url FROM "communityLinks";
   SELECT id, "heroHeadline", "heroSubheadline", "aboutShortText" FROM "siteSettings";
   SELECT id, "senderName", "senderEmail", "replyTo", enabled FROM "emailConfig";
   ```
2. Or update safely through the Admin UI (`Admin → Email centre → Acceptance email / Reminders`, `Admin → Content → Site & community links`) or run targeted primary-key updates once reviewed:
   ```sql
   -- Example targeted updates (verify IDs and review copy first):
   UPDATE "communityLinks"
   SET label = 'IDEATE & INNOVATE WhatsApp Community', "updatedAt" = now()
   WHERE key = 'whatsapp-group' AND label = 'NEXT MIND WhatsApp Community';

   -- Review existing emailTemplates and scheduledEmailRules individually before updating,
   -- or use "Restore default" in Admin → Email centre for the acceptance template.
   ```

---

## 8. Internal Identifiers Intentionally Preserved

Per `phase2.md` §5 and §10 compatibility requirements, the following internal identifiers and contracts were intentionally preserved:
- **Database Schema & Enums (`drizzle/schema.ts`, `supabase/schema.sql`):** `programs`, `programId`, `programWebinarDetails`, `programSpeakers`, `program_type`, `program_status`, `featuredProgramId`, and unique constraint names.
- **Public & Admin Routes:** `/programs` and `/programs/[slug]` (no broken links or premature `/1.0` / `/cohorts/[slug]` restructuring).
- **tRPC Router & Procedure Names (`server/routers.ts`):** `public.programs`, `public.program`, `admin.programs`, `admin.program`, `admin.createProgram`, `admin.updateProgram`, `admin.setProgramPublished`, `admin.setProgramArchived`, `admin.setProgramSpeakers`, `admin.saveWebinarDetails`, etc.
- **Storage Folders:** `site-images/programs/` upload path (`folder: "programs"`).
- **Email Merge Tags:** `{{programTitle}}`, `{{programDate}}`, `{{programUrl}}`, `{{programDetails}}` (internal template contract preserved).
- **Internal Process-Local `globalThis` Keys:** `__tnmMockStore` (`server/db.ts`), `__tnmLocalStorage` (`server/storage.ts`), `__tnmDevJwtSecret`, `__tnmWarnedDevJwtSecret` (`server/_core/authSecret.ts`).

---

## 9. Compatibility Decisions

- **Browser `localStorage` Migration:**
  - `ThemeContext.tsx`: Reads `ii-theme` first, falls back to legacy `next-mind-theme` on first load, migrates to `ii-theme`, and removes the legacy key only after saving safely.
  - `ProgramSelection.tsx`: Reads `ii-selected-cohorts` first, falls back to legacy `nm-selected-programs`, migrates stored cohort selections to `ii-selected-cohorts` without erasing existing user selections.
  - `Admin.tsx` (`EmailSettings`): Reads `ii-general-email-recipients` first with read fallback to `next-mind-general-email-recipients`.
- **Query Parameter Backward Compatibility:**
  - `Register.tsx` reads `?cohort=` first and falls back to `?program=`, keeping all existing inbound registration links working.

---

## 10. Commands / Tests Run and Exact Outcomes

| Command / Tool | Purpose | Outcome |
| --- | --- | --- |
| `npm run check` (`tsc --noEmit && tsc -p tsconfig.test.json --noEmit`) | TypeScript verification across app, server, and test suites | **Passed** (0 errors) |
| `npm test` (`vitest run`) | Unit & security test suites (`8` files, `34` tests) | **Passed** (`8` files passed, `34` tests passed) |
| `compile_applet` (`next build`) | Production Next.js 15 App Router build & Google font compilation | **Passed** (`Build succeeded - the applet is compiled`) |
| `lint_applet` (`eslint .`) | ESLint validation across repository | **Passed** (`Linting completed successfully`) |
| `npx next dev -p 3106` + `curl` route smoke test | Live SSR HTTP status, title tags, assets, and tRPC check across routes | **Passed** (`/` 200, `/programs` 200, `/programs/a-balanced-human-in-the-ai-era` 200, `/programs/nonexistent-slug` 404, `/register` 200, `/partner` 200, `/contact` 200, `/auth` 200, `/admin` 200, `/robots.txt` 200, `/sitemap.xml` 200, `/logo.png` 200, `/favicon.png` 200, `/preview.png` 200; `0` legacy brand hits on all rendered routes) |
| `npx next start -p 3105` (no `DATABASE_URL`) | Verify fail-closed DB behaviour in production mode | Verified DB-backed routes return `500` when `NODE_ENV=production` lacks `DATABASE_URL` / `POSTGRES_URL` (fail-closed preserved) |
| Python codebase scan across active files | Search for remaining legacy brand, domain, and identifier occurrences | **Passed** (`0` unintended active UI/brand strings; `28` intentional/documented occurrences listed below) |

---

## 11. Remaining Old-Brand References (With Reasons)

1. **Individual Speaker Identity (`Coach Jam`):** `server/db.ts:155`, `drizzle/seed_first_webinar.sql:20,26` — Personal speaker attribution preserved per `phase2.md` §2.3.
2. **Legacy `localStorage` Read-Fallbacks:** `ThemeContext.tsx:16` (`next-mind-theme`), `ProgramSelection.tsx:8` (`nm-selected-programs`), `Admin.tsx:491` (`next-mind-general-email-recipients`), and documentation note in `design.md:49` — Required to prevent silently clearing existing users' saved theme, selected cohorts, or admin recipient lists.
3. **Internal `globalThis` Symbols:** `server/db.ts:238,241` (`__tnmMockStore`), `server/storage.ts:9,11` (`__tnmLocalStorage`), `server/_core/authSecret.ts:11,12,34-37,44` (`__tnmDevJwtSecret`, `__tnmWarnedDevJwtSecret`) — Process-local internal runtime identifiers preserved per §10.
4. **Legacy Storage Route Fallback / Historical Auth Artifacts:** `server/storage.ts:90,97` (`/manus-storage/`), `server/_core/notification.ts:61`, `drizzle/0006_local_auth.sql:3`, `.gitignore:112` — Preserved legacy compatibility paths / historical migration files.
5. **Historical Reference SQL & Documentation / Repo Scripts:** `drizzle/REFERENCE_phase6_scheduled_emails.sql`, `scripts/*.py`, `PHASE1_TECHNICAL_AUDIT.txt`, `MIGRATION_NOTES.md`, `MAILCOMPOSER_CHANGES.md`, `REGISTER_FLOW.md`, `identity-audit.md`, `phase1.md`, `phase2.md`, `template.json`, `bun.lock` — Historical artifacts intentionally untouched.
6. **Mail Composer Scoped CSS:** `client/src/components/mail-composer/styles.css:1,4` uses `'DM Sans'` strictly scoped inside `.mail-composer-scope` per `phase2.md` §6 ("Preserve scoped mail-composer typography unless a clearly visible former-brand font reference must be updated").

---

## 12. Known Limitations & Owner Decisions Required

1. **Visual Headless Browser Review Unavailable:** Route HTML, HTTP status codes, metadata, asset availability, and CSS font-token definitions (`--font-space-grotesk`, `--font-jetbrains-mono`, `--font-sora`) were verified via `next build` and live HTTP responses, but an interactive headless browser screenshot/DOM layout inspection at desktop and mobile viewports was not executed in this environment. Manual visual inspection in a browser across mobile (`375px`) and desktop viewports is recommended.
2. **Production Domain Unconfirmed:** Set `PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_URL` once the final **IDEATE & INNOVATE** production domain is confirmed.
3. **Existing Homepage Fallback Copy Retained (No Copy Invented):** Per `phase2.md` §2.4, `/app/page.tsx` fallback copy (`"Your next move starts with AI."`, `"Learn. Create. Build."`) was retained rather than invented. Review during Phase 3 content/copy planning.
4. **Live Supabase Persisted Data:** Existing persisted rows in `emailTemplates`, `scheduledEmailRules`, `communityLinks`, `siteSettings`, and `emailConfig` on any connected Supabase database must be reviewed and updated using Admin UI or the non-destructive SQL plan in Section 7.
5. **No `.git` Directory in Workspace:** `git status` reported `not a git repository: .git` in the sandbox workspace, so changes are recorded directly via file audit and `phase2-implementation-report.md` rather than a `git diff`.

---

## 13. Phase Boundary Confirmation

**Confirmed:** Phase 2 stopped strictly after identity migration, public `Cohorts` terminology updates, typography implementation, verification, and this report. **No Phase 3 website redesign / product restructuring** (e.g., galleries, certificate systems, Get DP, `/1.0` static routes, or LMS features) and **no Phase 4 shared Aurelith Supabase migration** were started or performed.
