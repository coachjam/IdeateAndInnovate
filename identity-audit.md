# Identity & Branding Audit — `THE NEXT MIND` → `IDEATE & INNOVATE` (by Aurelith)

**Audit Type:** Phase 2 Preliminary Read-Only Identity Audit  
**Repository:** `coachjam/IdeateAndInnovate`  
**Target Platform Identity:** `IDEATE & INNOVATE`  
**Target Organiser:** `Aurelith`  
**Target First Cohort:** `Ideate & Innovate 1.0` (intended route `/1.0`)  
**Target Typography:** `Space Grotesk` (Display / Headings / Brand), `JetBrains Mono` (Body / Supporting Copy), `Sora` (CTAs)  
**Mode:** Strictly Read-Only (no source, config, CSS, route, asset, or database modifications performed)

---

## 1. Executive Summary

The codebase was recently reconstructed onto native Next.js 15 App Router (Phase 1) and already received an **Ideate & Innovate** colour/gradient visual layer (`--ii-logo-gradient`, `--ii-ice-blue-gradient`, `--ii-white`, `BrandLogo`, `FloatingLogoBackground`, `public/logo.png`, `public/logo-master.png`, `public/favicon.png`, `public/preview.png`). However, the **product name, organiser attribution, domain defaults, metadata, email templates, seed data, routes, and `Programs` taxonomy** remain heavily embedded with the legacy **`THE NEXT MIND`**, **`Coach Jam Digital Solutions`**, **`JAM TO THE WORLD`**, and **`AI FOR STUDENTS`** identities.

Across the audited codebase (`245` total non-excluded repository files), this audit verified:
- **102 lines across 42 files** containing explicit legacy identity references (`THE NEXT MIND`, `NEXT MIND`, `next-mind`, `Coach Jam`, `JAM TO THE WORLD`, `the-next-minds.vercel.app`, `__tnm*`, `nm-selected-programs`, `AI FOR STUDENTS`, `coachjam`).
- **648 lines across 53 files** containing `program` / `programs` references spanning user-facing copy, public routes (`/programs`, `/programs/[slug]`), tRPC endpoints, TypeScript types, PostgreSQL tables/columns/enums, and email merge fields.
- **Typography partial alignment:** `Space Grotesk` is already loaded for `.font-display` (`app/globals.css:1,235`), while `body` still uses `DM Sans` (`app/globals.css:1,223`), `JetBrains Mono` and `Sora` are not loaded anywhere, `next/font/google` is unused in `app/layout.tsx`, and Tailwind v4 `@theme inline` (`app/globals.css:7-39`) defines no `--font-*` tokens.
- **Residual visual/email leaks:** Legacy yellow hex `#f6cf64` still appears in HTML email link generation (`server/scheduled.ts:39`, `client/src/components/mail-composer/email.ts:40`), and an unused legacy image exists at `client/src/assets/next-mind-brand.jpeg`.
- **Live database persistence risk:** Updating source defaults will **not** automatically overwrite existing rows already stored in PostgreSQL (`emailTemplates`, `scheduledEmailRules`, `siteSettings`, `communityLinks`, `programs`, `speakers`). A deliberate data-migration or admin reset strategy is required alongside Phase 2 code changes.

---

## 2. Audit Methodology & Repository Inventory

### 2.1 Scope & Method
1. Enumerated all files in the repository excluding `node_modules/`, `.next/`, `.git/`, and `.aistudio/`.
2. Inspected entrypoints, App Router pages/APIs, client pages/components/contexts/utilities, server routers/DB/email/SEO/auth/storage modules, Drizzle schema & SQL reference/seed scripts, Supabase bootstrap SQL, public assets, and documentation.
3. Ran exact case-insensitive pattern searches across all source, config, schema, and documentation files for legacy brand names, organiser strings, storage keys, `program`/`programs` symbols, and font declarations.

### 2.2 Repository File Inventory (`245` total files)
| Area | File Count | Scope Audited |
| :--- | :---: | :--- |
| `app/` (Next.js App Router pages, layout, SEO, API routes) | 25 | Full line-level inspection of layout, public pages, auth/admin routes, sitemap, robots, cron |
| `client/src/` custom code (pages, components, contexts, lib, hooks, assets) | 38 | Full inspection of public pages, admin pages, `BrandLogo`, `FloatingLogoBackground`, `ThemeToggle`, `mail-composer`, contexts, `share.ts`, `csv.ts`, `const.ts` |
| `client/src/components/ui/` (shadcn primitives) | 46 | Verified via grep for font classes, brand strings, and legacy tokens (no old identity strings present) |
| `server/` (DB, routers, SEO, email, scheduler, storage, auth, tests) | 22 | Full inspection of `db.ts`, `routers.ts`, `seo.ts`, `email.ts`, `programs.ts`, `data/public.ts`, `scheduled.ts`, `scheduledRunner.ts`, `mailer.ts`, `storage.ts`, `_core/env.ts`, `_core/authSecret.ts`, `*.test.ts` |
| `shared/` (`const.ts`, `types.ts`, `_core/errors.ts`) | 3 | Full inspection (`shared/const.ts` + grep verification) |
| `drizzle/` (schema, seed, reference SQL, legacy 0000–0006 & meta) | 20 | Inspected `schema.ts`, `seed_first_webinar.sql`, `REFERENCE_*.sql`, grep across `drizzle/` (excluding generated `meta/` JSON snapshots) |
| `supabase/` (`schema.sql`) | 1 | Full line-level inspection (`374` lines) |
| `public/` (`logo.png`, `logo-master.png`, `favicon.png`, `preview.png`, `notification-sw.js`) | 5 | Full inspection of `notification-sw.js`; asset paths & usage audited (`design.md` dimensions checked; binary pixels not visually decoded) |
| Root configs & documentation (`package.json`, `next.config.ts`, `components.json`, `.env.example`, `vercel.json`, `README.md`, `design.md`, `*.md`) | 17 | Inspected `package.json`, `next.config.ts`, `components.json`, `.env.example`, `vercel.json`, `README.md`, `design.md`, and audited remaining `.md` docs via grep |
| `scripts/` (18 historical Python migration scripts) | 18 | Excluded from active runtime change scope (historical migration artifacts) |
| Other root dotfiles/lockfiles (`tsconfig*`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.ts`, `bun.lock`, etc.) | 10 | Checked presence; no legacy brand impact except `tsconfig.tsbuildinfo` ignored |

### 2.3 Explicitly Uninspected / External Areas
- **Live PostgreSQL / Supabase database contents:** Admin-editable rows in `siteSettings` (`heroHeadline`, `heroSubheadline`, `aboutShortText`), `emailTemplates`, `emailConfig` (`senderName`, `senderEmail`), `scheduledEmailRules`, `communityLinks`, `programs`, and `speakers` in the live database could not be queried from read-only source inspection.
- **Vendored Tiptap helper files:** `client/src/components/mail-composer/tiptap*` (if any) excluded from `program` count; UI-primitive internals in `client/src/components/ui/*` audited by grep rather than manual line-by-line reading.
- **Binary pixel contents** of `public/logo.png`, `public/logo-master.png`, `public/favicon.png`, `public/preview.png`, and `client/src/assets/next-mind-brand.jpeg` (note: `preview.png` MUST be visually verified by the user to ensure it does not depict "THE NEXT MIND").
- **Missing root files:** Neither `metadata.json` nor `public/manifest.json` / `app/manifest.ts` currently exists in the repository.

---

## 3. Complete Inventory of `THE NEXT MIND` & Legacy Brand References

Total verified: **102 lines across 42 files**. Detailed breakdown below:

### 3.1 Public Pages, Layout & Metadata (`app/`)

| File Path | Component / Symbol | Current Implementation | Proposed Change | Risk | Rationale |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `app/layout.tsx:13` | `appUrl` fallback | `"https://the-next-minds.vercel.app"` | Update fallback to canonical Aurelith/I&I domain (e.g., `"https://iai.aurelith.dev"` — confirm final canonical domain with owner) while preserving `PUBLIC_APP_URL` override | **Medium** | Controls `metadataBase` for all OG/Twitter/canonical metadata if `PUBLIC_APP_URL` is unset |
| `app/layout.tsx:17,34,38,44,50` | `metadata` (`title`, `openGraph`, `twitter`) | `"THE NEXT MIND — AI for Students"`, `siteName: "THE NEXT MIND"`, `alt: "THE NEXT MIND — AI for Students"` | Replace with `"IDEATE & INNOVATE"` (e.g., `"IDEATE & INNOVATE — by Aurelith"` / approved tagline), `siteName: "IDEATE & INNOVATE"` | **Low** | Root metadata fallback across all pages |
| `app/layout.tsx:19,51` | `metadata.description`, `twitter.description` | References `THE NEXT MIND — AI for Students`, `Coach Jam Digital Solutions`, `JAM TO THE WORLD` | Rewrite with approved `IDEATE & INNOVATE` & `Aurelith` description | **Low** | Public search snippet & link unfurl copy |
| `app/layout.tsx:21-24,27` | `metadata.keywords`, `authors` | `["THE NEXT MIND", "AI for students", "Coach Jam Digital Solutions", "JAM TO THE WORLD", ...]`, `authors: [{ name: "Coach Jam Digital Solutions" }]` | Update keywords to `IDEATE & INNOVATE`, `Aurelith`, cohorts/technology/innovation; `authors: [{ name: "Aurelith" }]` | **Low** | SEO & authorship attribution |
| `app/page.tsx:13,18,22,26` | `metadata` | Uses `${SITE_NAME} — AI for Students` | Replace `"AI for Students"` suffix with approved `IDEATE & INNOVATE` title/tagline (using `SITE_NAME` from `server/seo.ts`) | **Low** | Homepage browser tab & social share title |
| `app/page.tsx:32-33` | `DEFAULT_SUB` | `"A free initiative by Coach Jam Digital Solutions, under the ambition of JAM TO THE WORLD — webinars, workshops and courses for students and young creatives, all in one place."` | Rewrite fallback homepage subheadline to represent `IDEATE & INNOVATE` by `Aurelith` | **Low** | Visible above-the-fold homepage copy when `siteSettings.heroSubheadline` is null |
| `app/page.tsx:128` | Partner section `<h2>` | `Partner with NEXT MIND` | Update to `Partner with IDEATE & INNOVATE` (or `Partner with us` / `Partner with Aurelith`) | **Low** | Visible public homepage CTA heading |
| `app/partner/page.tsx:36` | `PartnerPage` intro `<p>` | `"...collaborating with THE NEXT MIND? Send your proposal."` | Replace `THE NEXT MIND` with `IDEATE & INNOVATE` (or `IDEATE & INNOVATE by Aurelith`) | **Low** | Public partnership intake copy |

### 3.2 Shared Chrome, Logo & Share Utilities (`client/src/`)

| File Path | Component / Symbol | Current Implementation | Proposed Change | Risk | Rationale |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `client/src/components/BrandLogo.tsx:10` | `BrandLogo` default `alt` | `alt = "THE NEXT MIND logo"` | Change default `alt` prop to `"IDEATE & INNOVATE logo"` | **Low** | Screen reader & fallback accessibility label |
| `client/src/components/programs/SiteHeader.tsx:18` | `PageShell` `<footer>` | `<span>THE NEXT MIND · JAM TO THE WORLD · Coach Jam Digital Solutions</span>` | Update to `IDEATE & INNOVATE · Organised by Aurelith` (or approved footer line) | **Low** | Global public footer across every public page |
| `client/src/components/programs/SiteHeaderClient.tsx:76-77` | `SiteHeaderNav` brand lockup | `alt="THE NEXT MIND logo"` and wordmark `<span>THE NEXT MIND</span>` | Update `alt` to `"IDEATE & INNOVATE logo"` and visible header wordmark to `IDEATE & INNOVATE` | **Medium** | Primary header lockup; check mobile horizontal width (`IDEATE & INNOVATE` is 17 chars vs 13 chars for `THE NEXT MIND`) so it does not crowd mobile toggle + hamburger menu |
| `client/src/components/programs/ShareSiteButton.tsx:8,17` | `ShareSiteButton` label state | `"Share THE NEXT MIND"` | Update to `"Share IDEATE & INNOVATE"` | **Low** | Homepage share CTA button |
| `client/src/components/programs/RegistrationSuccess.tsx:45` | Share button text | `{shared || "Share THE NEXT MIND"}` | Update to `{shared || "Share IDEATE & INNOVATE"}` | **Low** | Post-registration share CTA |
| `client/src/lib/share.ts:4,6` | `shareSite()` | `text = "THE NEXT MIND — free webinars, workshops and courses..."`, `navigator.share({ title: "THE NEXT MIND", ... })` | Update share `title` and `text` to `IDEATE & INNOVATE` & `Aurelith` cohort messaging | **Low** | Native OS share sheet & clipboard copy text |
| `client/src/assets/next-mind-brand.jpeg` | Unused static image asset | Orphaned 44 KB JPEG (`grep` shows zero imports anywhere in `app/`, `client/`, `server/`) | Delete during Phase 2 cleanup (after confirming no external hotlink expects it in git) | **Low** | Unreferenced legacy asset |

### 3.3 Authentication, Admin UI & Client Storage Keys (`client/src/`)

| File Path | Component / Symbol | Current Implementation | Proposed Change | Risk | Rationale |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `client/src/pages/Auth.tsx:87,89,94` | `AuthForm` branding header & eyebrow | `alt="THE NEXT MIND"`, wordmark `THE NEXT MIND`, eyebrow `THE NEXT MIND · Admin` | Update all 3 to `IDEATE & INNOVATE` / `IDEATE & INNOVATE · Admin` | **Low** | Admin sign-in / bootstrap / invite signup screen |
| `client/src/components/admin/AdminAccessGate.tsx:16,22` | `AdminAccessGate` | `alt="THE NEXT MIND"`, `"Sign in to manage THE NEXT MIND registrations."` | Update to `"IDEATE & INNOVATE"` and `"Sign in to manage IDEATE & INNOVATE registrations."` | **Low** | Unauthenticated `/admin` gate |
| `client/src/components/admin/AdminInviteClient.tsx:44` | `AdminInviteClient` | `alt="THE NEXT MIND"` | Update `alt` to `"IDEATE & INNOVATE"` | **Low** | Admin invitation redemption screen |
| `client/src/pages/Admin.tsx:166,170` | `AdminShell` sidebar header | `alt="THE NEXT MIND"`, sidebar title `THE NEXT MIND` | Update to `IDEATE & INNOVATE` | **Low** | Admin console persistent sidebar identity |
| `client/src/pages/Admin.tsx:518` | `EmailSettings` sender placeholder | `placeholder="THE NEXT MIND"` | Update placeholder to `"IDEATE & INNOVATE"` | **Low** | Admin email sender setup hint |
| `client/src/pages/Admin.tsx:714,717,720` | `NotificationSettings.sendTest` | `tag: "next-mind-test"`, title `"THE NEXT MIND"` (in both SW `showNotification` and fallback `new Notification`) | Update notification title to `"IDEATE & INNOVATE"` and tag to `"ii-test"` / `"ideate-innovate-test"` | **Low** | Admin test browser notifications |
| `client/src/pages/Admin.tsx:490` | `GENERAL_RECIPIENTS` localStorage key | `"next-mind-general-email-recipients"` | Either retain key with comment OR migrate with read-fallback (`ii-general-email-recipients`) | **Medium** | Renaming key clears saved recipient checkboxes in admin browsers unless read fallback is added |
| `client/src/contexts/ThemeContext.tsx:15` | `STORAGE_KEY` | `"next-mind-theme"` | Either keep stable OR migrate to `"ii-theme"` with one-time read fallback from `"next-mind-theme"` | **Medium** | Changing without fallback resets returning users' Light/Dark preference |
| `client/src/contexts/ProgramSelection.tsx:7` | `KEY` sessionStorage | `"nm-selected-programs"` | Migrate to `"ii-selected-cohorts"` (or keep with read fallback) if selection context is updated | **Low** | Session-scoped only; low impact across page reloads |
| `client/src/pages/admin/SiteAdmin.tsx:67` | `CommunityLinks` label placeholder | `placeholder="NEXT MIND Telegram"` | Update placeholder to `"IDEATE & INNOVATE Telegram"` | **Low** | Admin UI placeholder |
| `client/src/pages/admin/RemindersAdmin.tsx:14,15` | `DEFAULTS.REMINDER` & `DEFAULTS.FOLLOW_UP` | Signatures end with `\n\nTHE NEXT MIND` | Update signatures to `IDEATE & INNOVATE` (or `IDEATE & INNOVATE · Aurelith`) | **Low** | Default body when admins add new reminder rules |
| `client/src/pages/admin/InboxAdmin.tsx:24,87` | `replyContent` & `Partnerships` reply subject | Signature `"Warm regards,<br>THE NEXT MIND team"`, subject `` `Re: NEXT MIND partnership — ...` `` | Update to `"Warm regards,<br>The IDEATE & INNOVATE team"` and `` `Re: IDEATE & INNOVATE partnership — ...` `` | **Low** | Admin reply composer prefill |
| `client/src/components/mail-composer/useAdminMail.tsx:9` | `EMAIL_BRANDING` | `{ brandName: "THE NEXT MIND", tagline: "AI FOR STUDENTS" }` | Update to `{ brandName: "IDEATE & INNOVATE", tagline: "ORGANISED BY AURELITH" }` (or approved tagline) | **Low** | Footer/alt branding in outbound composer emails |
| `client/src/components/mail-composer/email.ts:29,42,43` | `DEFAULT_HERO_IMAGE_URL` & fallbacks | `'https://the-next-minds.vercel.app/logo.png'`, fallback `'THE NEXT MIND'` & `'AI FOR STUDENTS'` | Update hero fallback URL to canonical `IDEATE & INNOVATE` host + fallback brand/tagline strings | **Medium** | Fallback rendered in recipient email HTML when `branding` fields are omitted |

### 3.4 Server SEO, Email, Routers, DB & Internal Globals (`server/`)

| File Path | Component / Symbol | Current Implementation | Proposed Change | Risk | Rationale |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `server/seo.ts:8,9,69,77,78` | `SITE_NAME`, `DEFAULT_DESCRIPTION`, `programMeta`, `STATIC_PAGES` | `SITE_NAME = "THE NEXT MIND"`, `DEFAULT_DESCRIPTION` mentions Coach Jam & JAM TO THE WORLD, JSON-LD `organizer.name = "Coach Jam Digital Solutions"`, `/partner` & `/contact` descriptions mention `THE NEXT MIND` | Update `SITE_NAME = "IDEATE & INNOVATE"`, `organizer.name = "Aurelith"`, and rewrite `DEFAULT_DESCRIPTION` + `STATIC_PAGES` descriptions | **Low** | Single source of truth used by `app/*/page.tsx`, `sitemap`, `seo.test.ts` |
| `server/_core/env.ts:14` | `ENV.publicAppUrl` | Fallback `"https://the-next-minds.vercel.app"` | Update fallback URL to canonical production URL (keep `PUBLIC_APP_URL` env override) | **Medium** | Used by `sitemap.ts`, `robots.ts`, `programDetail`, `scheduledRunner`, `email.ts`, `routers.ts` |
| `server/email.ts:61-63` | `DEFAULT_SUBJECT`, `DEFAULT_BODY`, `DEFAULT_HTML` | Subject `"🎉 You're in — THE NEXT MIND"`, body references `THE NEXT MIND — AI FOR STUDENTS`, `Coach Jam Digital Solutions`, `JAM TO THE WORLD`, `Welcome to THE NEXT MIND.`, HTML `alt="THE NEXT MIND — AI for Students"` | Rewrite defaults for `IDEATE & INNOVATE` & `Aurelith` | **Medium** | Used on initial DB seed (`ensureDefaults`) and `"Restore default"` in Admin; does **not** overwrite existing DB `emailTemplates` rows automatically |
| `server/programs.ts:97,99` | `buildConfirmationEmail` | `"Welcome to THE NEXT MIND — a JAM TO THE WORLD initiative by Coach Jam Digital Solutions."` & subject `` `You're registered for ${programs.length} NEXT MIND programs` `` | Update to `IDEATE & INNOVATE` / `Aurelith` and cohort terminology | **Low** | Sent immediately upon public registration |
| `server/routers.ts:287` | `admin.sendTestEmail` | Subject/body/HTML `"THE NEXT MIND email connection test"` / `"This is a live connection test from THE NEXT MIND."` | Update to `"IDEATE & INNOVATE email connection test"` / `"from IDEATE & INNOVATE"` | **Low** | Admin email test endpoint |
| `server/db.ts:155,169` | `createMockStore()` seed data | Line 155: speaker `Coach Jam` (`role: "The AI User"`); Line 169: link label `"NEXT MIND WhatsApp Community"` | Update community link label to `"IDEATE & INNOVATE WhatsApp Community"`; **verify with owner** whether speaker `Coach Jam` stays as an actual speaker | **Low** | Ephemeral preview/dev mock store seed |
| `server/db.ts:238,241` | `globalForMock.__tnmMockStore` | Internal `globalThis` singleton key `__tnmMockStore` | Optional cleanup to `__iiMockStore` (purely internal) | **Low** | Process-local dev/preview symbol |
| `server/_core/authSecret.ts:11-12,34-37,44` | `__tnmDevJwtSecret`, `__tnmWarnedDevJwtSecret` | Internal `globalThis` keys | Optional rename to `__iiDevJwtSecret` / `__iiWarnedDevJwtSecret` | **Low** | Internal dev-only secret cache |
| `server/storage.ts:9,11` | `__tnmLocalStorage` | Internal `globalThis` key | Optional rename to `__iiLocalStorage` | **Low** | Internal dev-only storage map |
| `server/seo.test.ts:10` | Unit test assertion | Expects `"— THE NEXT MIND"` | Update test expectation to `"— IDEATE & INNOVATE"` alongside `server/seo.ts` | **Low** | Keeps Vitest suite green |
| `server/programs.test.ts:49` | Unit test assertion | Expects `"You're registered for 2 NEXT MIND programs"` | Update test expectation alongside `server/programs.ts` | **Low** | Keeps Vitest suite green |

### 3.5 Database Schema, SQL Reference Files, Config & Documentation

| File Path | Component / Section | Current Implementation | Proposed Change | Risk | Rationale |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `drizzle/schema.ts:35` | Schema section comment | `// --- NEXT MIND platform: programs / webinars / speakers (PRD Phase 1) ---` | Update comment to `IDEATE & INNOVATE platform` | **Low** | Comment only; zero DDL impact |
| `drizzle/seed_first_webinar.sql:20,26,33` | Optional seed SQL | `Coach Jam` speaker + `'NEXT MIND WhatsApp Community'` link | Update community link label; confirm speaker `Coach Jam` with owner | **Low** | Manual seed script |
| `drizzle/REFERENCE_phase6_scheduled_emails.sql:46,56,66` | Reference SQL default email rules | Sign-off `THE NEXT MIND` in 3 `scheduledEmailRules` inserts | Update sign-offs in reference SQL + plan SQL `UPDATE` for existing live DB rows | **Medium** | Existing live DB rows retain old signature unless updated |
| `supabase/schema.sql:1,353,363,373` | Bootstrap SQL header comment & default rules | Header `-- THE NEXT MIND — initial schema` and 3 `scheduledEmailRules` sign-offs `THE NEXT MIND` | Update header comment and rule signatures | **Medium** | Affects fresh Supabase bootstraps + highlights live DB drift |
| `package.json:2` | `"name"` | `"the-next-mind"` | Update to `"ideate-and-innovate"` | **Low** | Package metadata |
| `README.md:1,3` | Top heading & intro | `# THE NEXT MIND` / `AI for Students` | Rewrite README for `IDEATE & INNOVATE` by `Aurelith` (also note README is stale from pre-Next.js Vite era, e.g., line 72 mentions Vite/`api/index.ts`) | **Low** | Developer onboarding accuracy |
| `design.md:1,3,49` | Title & `localStorage` reference | `# Ideate & Innovate (THE NEXT MIND)` and `localStorage["next-mind-theme"]` | Remove `(THE NEXT MIND)` parenthetical; sync theme storage key if renamed | **Low** | Design documentation |
| `MIGRATION_NOTES.md:1`, `MAILCOMPOSER_CHANGES.md:1`, `REGISTER_FLOW.md:15`, `SCHEDULING.md:12`, `phase1.md:4` | Historical/ops docs | `SCHEDULING.md:12` has pg_cron job name `'next-mind-reminders'`; others are historical notes | Update `SCHEDULING.md` example cron name (`'ii-reminders'`); leave or add deprecation banner to historical Phase 1 docs (`phase1.md`, `MIGRATION_NOTES.md`, etc.) as decided | **Low** | Operational docs vs historical audit trail |

---

## 4. Organisation & Attribution Audit (`Aurelith` vs `Coach Jam Digital Solutions` / `JAM TO THE WORLD`)

Currently, the organiser identity is split across three roles in the codebase:
1. **Parent / Organising Entity (`Coach Jam Digital Solutions` + initiative `JAM TO THE WORLD`):**
   - `app/layout.tsx:19,23,24,27,51`
   - `app/page.tsx:33`
   - `client/src/components/programs/SiteHeader.tsx:18`
   - `server/seo.ts:9,69` (includes Schema.org `Event.organizer`)
   - `server/email.ts:62` (`DEFAULT_BODY`)
   - `server/programs.ts:97` (`buildConfirmationEmail`)
   - **Required Change:** Replace all 7 locations with **`Aurelith`** (e.g., `"IDEATE & INNOVATE — organised by Aurelith"`, JSON-LD `organizer: { "@type": "Organization", name: "Aurelith" }`).
2. **Event Speaker (`Coach Jam`):**
   - `server/db.ts:155` (`id: 2, name: "Coach Jam", role: "The AI User"`)
   - `drizzle/seed_first_webinar.sql:20,26`
   - **Important Distinction:** `Coach Jam` here is a **person/speaker record** alongside `Coach Ebunella` and `Coach Opeyemi` for the session *"A Balanced Human in the AI Era"*. Do **not** blindly find-and-replace `Coach Jam` → `Aurelith` without confirming whether `Coach Jam` remains an individual speaker on the `1.0` cohort/session.
3. **GitHub Repository Reference (`coachjam/IdeateAndInnovate`):**
   - Referenced in `phase1.md:4` (historical specification). Should remain unchanged unless repository ownership moves.

---

## 5. `Programs` → `Cohorts` Terminology Audit

Pattern audit detected **648 lines across 53 files** mentioning `program` / `programs`. Because `program` is deeply woven into database tables, foreign keys, Drizzle relations, tRPC endpoints, TypeScript types, and URL structure, changes must be strictly separated by layer:

### 5.1 User-Facing Copy (Must Migrate to `Cohorts` / `Cohort` in Phase 2)
- **Navigation & Footer:**
  - `client/src/components/programs/SiteHeaderClient.tsx:13` (`{ href: "/programs", label: "Programs" }` → `"Cohorts"` or `"1.0"` — see Section 6)
  - `client/src/components/programs/SiteHeader.tsx:20` (Footer link `Programs`)
- **Public Homepage & Catalog (`app/page.tsx`, `client/src/pages/Programs.tsx`, `app/programs/[slug]/page.tsx`, `client/src/components/programs/*`):**
  - `app/page.tsx:71` (`Explore Programs`), `80` (`Featured program`), `83` (`View all programs →`), `88` (`no programs are open right now`), `96` (`No programs to show yet`)
  - `client/src/pages/Programs.tsx:55` (`<h1>Programs</h1>`), `57` (`Select one or more programs to register`), `61` (`no programs are open`), `107` (`Couldn't load programs`)
  - `app/programs/[slug]/page.tsx:23` (`Program not found`), `76` (`← All programs`), `262` (`Select this program, add any others you like...`)
  - `client/src/pages/Register.tsx:88,94,98,109,111,114,121,123,158,171,189` (`Select a program first`, `Confirm your programs`, `Browse programs`, `Add more programs`, `← Back to programs`, `Register for N programs`)
  - `client/src/components/programs/SelectionBar.tsx:15` (`N program(s) selected`)
  - `client/src/components/programs/RegistrationSuccess.tsx:46` (`Browse more programs`)
  - `client/src/components/programs/format.ts:1` (`TYPE_LABEL.OTHER: "Program"` → `"Cohort"` or `"Session"`)
  - `client/src/contexts/ProgramSelection.tsx:36` (Toast: `up to 10 programs at once`)
  - `client/src/lib/share.ts:4`, `app/page.tsx:33`, `server/seo.ts:76,79` (`"Programs — ..."`, `"Confirm your programs..."`)
- **Server-Sent Emails & Public API Error Messages:**
  - `server/programs.ts:26-29` (`REGISTRATION_CLOSED_MESSAGE` — `"This program is not available"`, etc.)
  - `server/programs.ts:93,99` (`buildConfirmationEmail` — `"N programs"`, `"N NEXT MIND programs"`)
  - `server/routers.ts:154,166,173,261,263` (`"Select at least one program."`, `"A selected program"`, `"already registered for this program."`, `"Program not found."`)
  - `server/scheduled.ts:15` (`describeRule` — `"before the program starts"` / `"after the program ends"`, shown in Admin `RemindersAdmin.tsx:74`)
- **Admin Console UI (`client/src/pages/Admin.tsx`, `client/src/pages/admin/*`, `client/src/lib/csv.ts`):**
  - `client/src/pages/Admin.tsx:150` (Sidebar nav `"Programs"`), `343` (Requests description), `354-355` (`All programs` filter), `378` (`Programs` table column header), `776` (`manage the programme`)
  - `client/src/pages/admin/ProgramOverview.tsx:11,14` (Dashboard section `Programs`, `"Upcoming programs"`, `"Ongoing programs"`, `"Completed programs"`)
  - `client/src/pages/admin/ProgramsAdmin.tsx:29-30,36,46,116,119-120,124,186-187` (`Programs & webinars`, `New program`, `Edit program`, `/programs/...` hints)
  - `client/src/pages/admin/SiteAdmin.tsx:11,29-30,53` (`Featured program`, `program pages`)
  - `client/src/pages/admin/SpeakersAdmin.tsx:38,62` (`Reusable across programs`, `removed from every program`)
  - `client/src/pages/admin/RemindersAdmin.tsx:54,90` (`registered for a program`, `before/after the program`)
  - `client/src/lib/csv.ts:19` (CSV export column header `"Program"`)

### 5.2 Public URLs & Routing (Medium–High Impact — Coordinate Redirects)
- `app/programs/page.tsx` (`/programs`)
- `app/programs/[slug]/page.tsx` (`/programs/[slug]`)
- `app/register/page.tsx` & `client/src/pages/Register.tsx:29` (`?program=<slug>`)
- `app/sitemap.ts:18,22` & `server/seo.ts:57,76,88,95-96`
- `server/scheduled.ts:65` (`programUrl = ${i.appUrl}/programs/${p.slug}`)
- `server/routers.ts:235` (`sendScheduledTest` sample URL `${ENV.publicAppUrl}/programs`)
- `client/src/components/programs/ProgramCard.tsx:21`, `RegistrationSuccess.tsx:27,46`, `Admin.tsx` links, `ProgramsAdmin.tsx:50`

### 5.3 Internal Technical Identifiers (RECOMMEND KEEPING STABLE IN PHASE 2)
- **PostgreSQL Schema (`drizzle/schema.ts`, `supabase/schema.sql`, `drizzle/REFERENCE_*.sql`):**
  - Tables: `programs`, `programWebinarDetails`, `programSpeakers`
  - Enums: `program_type`, `program_status`
  - Foreign Keys & Columns: `registrations.programId`, `siteSettings.featuredProgramId`, `programWebinarDetails.programId`, `programSpeakers.programId`
  - Unique constraints: `registrations_program_email_key`, `registrations_program_whatsapp_key`
- **tRPC Router Procedures (`server/routers.ts`):**
  - `public.programs`, `public.program`, `admin.programs`, `admin.program`, `admin.createProgram`, `admin.updateProgram`, `admin.setProgramPublished`, `admin.setProgramArchived`, `admin.setProgramSpeakers`, `register({ programIds })`, `registrations({ programId })`, `exportRegistrations({ programId })`, `saveSiteSettings({ featuredProgramId })`
- **Email Merge Tags (`server/scheduled.ts`, `RemindersAdmin.tsx:11`, `client/src/components/mail-composer/email.ts:52`):**
  - `{{programTitle}}`, `{{programDate}}`, `{{programUrl}}`, `{{programDetails}}`
  - **CRITICAL:** Existing saved `scheduledEmailRules` in PostgreSQL store these exact `{{program*}}` tokens. Renaming merge keys in code breaks live scheduled emails!
- **Recommendation:** Treat database table/column/enum names, tRPC procedure names, storage folder names (`site-images/programs/`), and `{{program*}}` merge variables as **internal backend identifiers** during Phase 2. Rename them only if/when Phase 4 rebuilds schemas on Aurelith's shared Supabase instance.

---

## 6. Cohort Architecture & `/1.0` Routing Analysis

### 6.1 Current Architecture
- **Homepage (`/`):** `app/page.tsx` renders the main platform landing hero, a single featured card (`siteSettings.featuredProgram`), community links, and partnership CTA.
- **Catalog (`/programs`):** `app/programs/page.tsx` renders `client/src/pages/Programs.tsx` showing all published rows from `programs` filtered by `UPCOMING | ONGOING | COMPLETED` tabs and `type`.
- **Detail (`/programs/[slug]`):** `app/programs/[slug]/page.tsx` looks up a single row in `programs` by `slug` (`getPublicProgramDetailData(slug)`), renders speakers, description, schedule, registration selection toggle, and Event JSON-LD (`server/seo.ts:56-73`). Missing/unpublished/archived slugs call `notFound()`.
- **Registration (`/register`):** Reads `useProgramSelection()` (`sessionStorage`) and optionally `?program=<slug>` (`Register.tsx:29`), allowing multi-select of up to 10 `programs` rows.

### 6.2 Gap Between Current Model and `Ideate & Innovate 1.0` (`/1.0`)
In the current schema, `programs` rows represent **individual deliverables/events** (e.g., `"a-balanced-human-in-the-ai-era"`, `type = "WEBINAR"`), whereas **Ideate & Innovate 1.0** is an **edition / cohort** intended to live at **`/1.0`**. Depending on product intent, `/1.0` maps in one of two ways:

| Option | How `/1.0` Works | DB & Code Impact | Fit for Future `/2.0` |
| :--- | :--- | :--- | :--- |
| **Option A — Edition-as-Cohort Row (`slug = "1.0"`)** | `Ideate & Innovate 1.0` is stored as a `programs` row with `slug = "1.0"`. A dedicated route `app/1.0/page.tsx` (or `app/[slug]/page.tsx` restricted to edition slugs) renders that cohort directly without adding a new DB table. | Minimal DB impact; reuses existing `programs`, `speakers`, `registrations.programId`, SEO, and reminders immediately. | **Good** if each cohort (`1.0`, `2.0`) is a single cohort entity. **Limitation:** If `1.0` contains *multiple* sub-webinars/sessions inside one cohort, a single row cannot group child sessions. |
| **Option B — `/cohorts` Catalog + `/1.0` Dedicated Edition Route (`cohorts` + optional child sessions)** | `/` remains the permanent **IDEATE & INNOVATE** platform homepage. `/cohorts` lists all cohorts/initiatives (replacing `/programs`), `/cohorts/[slug]` serves cohort/session details, and `/1.0` resolves specifically to the `1.0` cohort (either a dedicated `app/1.0/page.tsx` or `app/[cohortEdition]/page.tsx` matching `/^\d+\.\d+$/` or a `cohortSlug` column). | Preserves clean platform root `/`, enables `1.0` at `/1.0`, supports future `/2.0`, `/3.0` cleanly, and keeps `/programs` & `/programs/[slug]` as `308` permanent redirects to `/cohorts` & `/cohorts/[slug]` (or `/1.0`). | **Strongest** long-term architecture; cleanly handles both single-cohort landing and multi-session cohort curricula (if a `cohort` grouping field is added later in Phase 3/4). |

### 6.3 Routing & Collision Rules
- **Homepage Rule:** `/` MUST remain the permanent **IDEATE & INNOVATE** platform homepage (`app/page.tsx`). Do **not** redirect `/` to `/1.0`.
- **Reserved Routes (Cannot Collide):** `/`, `/admin`, `/admin/invite/[token]`, `/auth`, `/auth/signup/[token]`, `/contact`, `/partner`, `/register`, `/api/*`, `/manus-storage/*`, `/robots.txt`, `/sitemap.xml`, and static files in `public/`.
- **Safe Cohort Route Pattern:** Prefer either:
  1. Explicit edition route `app/[cohort]/page.tsx` guarded by `/^\d+(?:\.\d+)+$/` (e.g., `/1.0`, `/2.0`) calling `notFound()` for anything else, **or** explicit `app/1.0/page.tsx` backed by a shared server helper `getCohortByEdition("1.0")`, plus `/cohorts` and `/cohorts/[slug]` for the full cohort directory/sessions;
  2. Preserve `/programs` → `/cohorts` (or `/1.0`) and `/programs/[slug]` → `/cohorts/[slug]` with Next.js `redirect()` / `permanentRedirect()` (`308`) and support both `?cohort=` and `?program=` in `Register.tsx:29` so old shared links/emails never 404.
- **Admin Slug Validation (`server/routers.ts:100` & `client/src/pages/admin/ui.tsx:13`):**
  - **CRITICAL FINDING:** `slugSchema` in `server/routers.ts:100` is `/^[a-z0-9]+(?:-[a-z0-9]+)*$/` and `slugify` in `ui.tsx:13` strips dots (`.`)! If a cohort's slug in DB is set to `"1.0"`, **both `slugSchema` and `slugify` currently REJECT `"1.0"` because dots `.` are disallowed!** Either `slugSchema` must be updated to allow dots for version slugs (or an explicit `edition` / `routeSlug` field or mapping `"1-0"` ↔ `/1.0` must be used).

---

## 7. Typography & Design Token Audit

### 7.1 Current State
- **`app/globals.css:1`:** Loads Google Fonts via render-blocking CSS `@import`:
  ```css
  @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap');
  ```
- **`app/globals.css:7-39`:** `@theme inline` defines colour and radius variables only — **no `--font-sans`, `--font-mono`, `--font-display`, or `--font-cta` tokens exist**.
- **`app/globals.css:223,225,235`:**
  - `body` sets `font-family: 'DM Sans', system-ui, sans-serif;`
  - `button, input, select, textarea` sets `font: inherit;` (inherits `DM Sans` today; would inherit `JetBrains Mono` if `body` switches!)
  - `.font-display` sets `font-family: 'Space Grotesk', system-ui, sans-serif;`
- **`app/layout.tsx`:** Uses no `next/font/google` imports.

### 7.2 Target Typography System & Conflict Analysis

| Role | Target Font | Current Font | Target CSS Variable / Class | Conflicts & Engineering Risks |
| :--- | :--- | :--- | :--- | :--- |
| **Brand identity, Headings, Display** | **Space Grotesk** | `Space Grotesk` (`.font-display` only) | `--font-space-grotesk` / `--font-display` + `h1..h6`, `.ii-heading`, `.font-display`, header brand span | **Low Risk.** Already used via `.font-display` in most headings; ensure all headings (`h1`–`h4`) and brand wordmark explicitly inherit Space Grotesk even without manually repeating `.font-display`. |
| **Body text & Supporting descriptions** | **JetBrains Mono** | `DM Sans` (`body`) | `--font-jetbrains-mono` / `--font-body` on `body` | **HIGH VISUAL/LAYOUT RISK.** `JetBrains Mono` is a wide monospaced typeface (~25% wider advance width than `DM Sans`). Setting it globally on `body` impacts: (1) Admin multi-column tables (`Admin.tsx:377,387,666,778,859`) which may wrap/clip horizontally; (2) Dense form labels, hint text, and mobile 375px cards; (3) Navigation links (`SiteHeaderClient.tsx:80`) and long URLs. Requires font-size/line-height tuning and responsive check across all public & admin screens. |
| **CTA text & Call-to-Action elements** | **Sora** | Inherits `DM Sans` via `font: inherit` | `--font-sora` / `--font-cta` applied to `.ii-btn-primary`, `.ii-btn-secondary`, `.ii-floating-bar a`, `.ii-btn-cta`, primary `<Link>`/`<button>` CTAs | **MEDIUM CONFLICT.** `app/globals.css:225` sets `button, input, select, textarea { font: inherit; }`. If `body` becomes `JetBrains Mono`, **every button will become monospace unless CTA classes and button controls explicitly override `font-family: var(--font-cta), system-ui, sans-serif`!** Also decide whether non-CTA UI buttons (admin tabs, table delete/edit actions, icon buttons) use `Sora` or body/UI font. |

### 7.3 Sub-System Font Exceptions
- **Mail Composer (`client/src/components/mail-composer/styles.css:1,4,33,36,38,58,73,98,104,120,151,164,223,227,230`):** Scoped inside `.mail-composer-scope` using `'DM Sans'`, `'DM Mono'`, and `'Fraunces'`. Because `.mail-composer-scope` overrides `font-family`, it will stay isolated from global `JetBrains Mono` changes unless intentionally aligned later.
- **Outbound Transactional Emails (`server/email.ts:63`, `client/src/components/mail-composer/email.ts:49`):** Use `Arial, Helvetica, sans-serif`. **Keep email-safe system fonts** for recipient email clients (Gmail/Outlook strip custom webfont `@import`s).
- **Recommended Loading Strategy:** Replace `@import url(...)` in `app/globals.css:1` with `next/font/google` (`Space_Grotesk`, `JetBrains_Mono`, `Sora`) in `app/layout.tsx`, attaching CSS variables (`--font-display`, `--font-body`, `--font-cta`) to `<html>` and registering them in Tailwind v4 `@theme inline` (`app/globals.css`).

---

## 8. Navigation, Header, Footer & Brand Assets Audit

- **Header (`client/src/components/programs/SiteHeaderClient.tsx:74-131`):**
  - Displays `<BrandLogo />` (`40x40`) + `THE NEXT MIND` span; links: `Home`, `Programs`, `Partner`, `Contact`.
  - **Width check:** `"IDEATE & INNOVATE"` is wider than `"THE NEXT MIND"`, especially in `JetBrains Mono` or `Space Grotesk` with `tracking-[.22em]`. At `320px–375px` mobile widths, verify that `tracking-[.12em]` / `text-xs` prevents wrapping or squeezing `<ThemeToggle />` and the mobile menu button.
- **Footer (`client/src/components/programs/SiteHeader.tsx:17-24`):**
  - Displays `THE NEXT MIND · JAM TO THE WORLD · Coach Jam Digital Solutions` and `Programs / Partner with us / Contact`. Update attribution to `IDEATE & INNOVATE · Organised by Aurelith` and links to `Cohorts` / `1.0`.
- **Brand Assets (`public/` & `client/src/assets/`):**
  - `public/logo.png` (`480×480` transparent ice-blue gradient I&I mark) — used by `BrandLogo.tsx`, `FloatingLogoBackground.tsx`, `Admin.tsx` notification `icon`, `server/email.ts:63`, `client/src/components/mail-composer/email.ts:29`, `app/globals.css:391-392`.
  - `public/logo-master.png` (`480×480` deep-blue gradient I&I master mark) — keep preserved.
  - `public/favicon.png` (`192×192`) — used in `app/layout.tsx:29-30` and `Admin.tsx:89,714`.
  - `public/preview.png` (`1200×630` OG/Twitter image) — referenced in `app/layout.tsx:41,52`, `app/page.tsx:22,28`, `app/programs/page.tsx`, `app/register/page.tsx`, `app/partner/page.tsx`, `app/contact/page.tsx`, `server/seo.ts:59,84`. **Must be visually verified before Phase 2 sign-off** to confirm it reflects `IDEATE & INNOVATE` rather than `THE NEXT MIND`.
  - `client/src/assets/next-mind-brand.jpeg` — legacy unused asset; remove in Phase 2.
- **Web App Manifest:** No `public/manifest.json` or `app/manifest.ts` exists yet. Adding one during Phase 2/3 can declare `name: "IDEATE & INNOVATE"`, `short_name: "I&I"`, `theme_color: "#020C32"`.

---

## 9. SEO, Metadata, OpenGraph, Structured Data, Sitemap & Robots Audit

| Area | Current State | Required Phase 2 Change | Risk |
| :--- | :--- | :--- | :---: |
| **Base URL (`ENV.publicAppUrl` & `app/layout.tsx:13`)** | Hardcoded fallback `"https://the-next-minds.vercel.app"` in two separate places (`app/layout.tsx:13` and `server/_core/env.ts:14`) | Consolidate to single `ENV.publicAppUrl` with updated fallback (`iai.aurelith.dev` or `I&I.vercel.app` — confirm canonical) | **Medium** |
| **Root & Static Metadata (`app/layout.tsx`, `app/page.tsx`, `app/partner/page.tsx`, `app/contact/page.tsx`, `app/auth/*`, `app/admin/*`, `app/not-found.tsx`, `server/seo.ts`)** | `SITE_NAME = "THE NEXT MIND"`, Coach Jam / JAM TO THE WORLD descriptions, `/programs` static title/description | Update `SITE_NAME = "IDEATE & INNOVATE"`, Aurelith descriptions, `/cohorts` & `/1.0` titles/descriptions | **Low** |
| **Structured Data JSON-LD (`server/seo.ts:61-71`, rendered in `app/programs/[slug]/page.tsx:66-73`)** | Emits `@type: "Event"` with `url: ${origin}/programs/${p.slug}` and `organizer: { "@type": "Organization", name: "Coach Jam Digital Solutions" }` | Change `organizer.name` to `"Aurelith"` and update canonical `url` to the cohort route | **Low** |
| **Sitemap (`app/sitemap.ts`, `server/seo.ts:91-99`)** | Lists `/`, `/programs`, `/partner`, `/contact`, and `/programs/${slug}` | Include `/1.0` (and `/cohorts` + `/cohorts/${slug}`); exclude redirect-only legacy `/programs` once migrated | **Medium** |
| **Robots (`app/robots.ts`, `server/seo.ts:87-89`)** | Disallows `/admin`, `/auth`, `/register`, `/api/`; links `${origin}/sitemap.xml` | Preserve disallow rules; ensure `ENV.publicAppUrl` reflects new domain | **Low** |
| **Note on Dead Helper Functions (`server/seo.ts:22-48,82-85,87-99`)** | `metaBlock`, `applyMeta`, `staticMeta`, `buildRobots`, `buildSitemap` are Phase-0 Vite/Express HTML-injection helpers still unit-tested in `server/seo.test.ts` (Next.js now uses `app/sitemap.ts`, `app/robots.ts`, and Metadata API) | Update `SITE_NAME` & `STATIC_PAGES` consumed by both Next.js routes and tests; keep or prune dead helpers carefully so `server/seo.test.ts` passes | **Low** |

---

## 10. Email Templates, Mail Composer, Reminders & Notifications Audit

### 10.1 Transactional & Automated Emails
1. **Acceptance Email Defaults (`server/email.ts:61-63`):**
   - Subject: `"🎉 You're in — THE NEXT MIND"`
   - Body: references `THE NEXT MIND — AI FOR STUDENTS`, `Coach Jam Digital Solutions`, `JAM TO THE WORLD`, `Welcome to THE NEXT MIND.`
   - HTML shell `DEFAULT_HTML`: `<img src="${ENV.publicAppUrl}/logo.png" alt="THE NEXT MIND — AI for Students" ...>`
2. **Registration Confirmation Email (`server/programs.ts:73-100`):**
   - Body line 97: `"Welcome to THE NEXT MIND — a JAM TO THE WORLD initiative by Coach Jam Digital Solutions."`
   - Subject line 99: `` `You're registered for ${programs.length} NEXT MIND programs` ``
3. **Scheduled Reminders & Follow-ups (`server/scheduled.ts`, `RemindersAdmin.tsx:14-15`, `supabase/schema.sql:343-373`, `drizzle/REFERENCE_phase6_scheduled_emails.sql:36-66`):**
   - Default seed bodies end with `THE NEXT MIND`.
   - `RemindersAdmin.tsx` uses `THE NEXT MIND` for newly created rule defaults.
   - **Legacy Brand Colour Leak (`#f6cf64`):** `server/scheduled.ts:39` (`linkify`) styles auto-linked URLs in reminder/follow-up HTML emails with legacy yellow `style="color:#f6cf64;"`. Replace with brand ice-blue `#CEDAFF` (on dark `#0f1726` email container).
4. **Mail Composer (`client/src/components/mail-composer/`):**
   - `useAdminMail.tsx:9`: `EMAIL_BRANDING = { brandName: "THE NEXT MIND", tagline: "AI FOR STUDENTS" }`.
   - `email.ts:29,40,42-43`: `DEFAULT_HERO_IMAGE_URL = 'https://the-next-minds.vercel.app/logo.png'`, fallback `'THE NEXT MIND'` / `'AI FOR STUDENTS'`, and **legacy yellow `#f6cf64`** on attachment links (`email.ts:40`).
   - `MailComposer.tsx:43`: `starterContent` link uses `#0d6d71` (MailComposer's own teal theme — acceptable or align `#073BBB`).
   - `InboxAdmin.tsx:24,87`: Reply template `"Warm regards,<br>THE NEXT MIND team"` and subject `"Re: NEXT MIND partnership — ..."`.
5. **Admin Test Email (`server/routers.ts:287`):**
   - `"THE NEXT MIND email connection test"` and `"This is a live connection test from THE NEXT MIND."`

### 10.2 Browser & Service Worker Notifications
- `client/src/pages/Admin.tsx:714,717,720`: Test notification title `"THE NEXT MIND"`, tag `"next-mind-test"`.
- `public/notification-sw.js`: Brand-agnostic (`data.url || "/admin"`), no hardcoded old brand text; safe as-is.

### 10.3 **HIGH RISK: Live Database Override Persistence**
The PostgreSQL `emailTemplates` table (`ACCEPTANCE` / `GENERAL`), `scheduledEmailRules` table, `siteSettings` table, and `communityLinks` table store admin-editable strings in the database. Updating TypeScript defaults in `server/email.ts` or `supabase/schema.sql` **will NOT update already-deployed rows** in a persistent database. Phase 2 deployment requires either an explicit SQL migration / upsert script or an admin action (`Restore default` + editing `scheduledEmailRules` and `communityLinks`).

---

## 11. Database Schema, Seed Data, Storage Keys & Internal Symbols Audit

| Category | Item & Location | Safe to Rename in Phase 2? | Risk | Recommendation |
| :--- | :--- | :---: | :---: | :--- |
| **SQL Comments** | `drizzle/schema.ts:35`, `supabase/schema.sql:1` | Yes | **Low** | Update comments to `IDEATE & INNOVATE` |
| **Seed & Mock Data Copy** | `server/db.ts:169`, `drizzle/seed_first_webinar.sql:33` (`NEXT MIND WhatsApp Community`), `supabase/schema.sql:353,363,373` | Yes | **Low** | Update to `IDEATE & INNOVATE`; clarify `Coach Jam` speaker record (`db.ts:155`, `seed_first_webinar.sql:20,26`) |
| **Package / Docs** | `package.json:2`, `README.md`, `design.md`, `SCHEDULING.md` | Yes | **Low** | Rename package & update active docs |
| **Internal `globalThis` Keys** | `__tnmMockStore` (`server/db.ts:238`), `__tnmDevJwtSecret` (`server/_core/authSecret.ts:11`), `__tnmLocalStorage` (`server/storage.ts:9`) | Optional | **Low** | Ephemeral dev memory only; safe to rename to `__ii*` |
| **Client Storage Keys** | `next-mind-theme` (`ThemeContext.tsx:15`), `next-mind-general-email-recipients` (`Admin.tsx:490`), `nm-selected-programs` (`ProgramSelection.tsx:7`) | Caution | **Medium** | Rename to `ii-*` **only with one-time read fallback** from legacy keys so user preferences/drafts aren't silently lost |
| **Notification Tag** | `next-mind-test` (`Admin.tsx:714`) | Yes | **Low** | Rename to `ii-test` |
| **Email Merge Tokens** | `{{programTitle}}`, `{{programDate}}`, `{{programUrl}}`, `{{programDetails}}` (`server/scheduled.ts`, `RemindersAdmin.tsx`) | **NO** | **High** | Keep unchanged in Phase 2; live `scheduledEmailRules` rows in DB reference these exact tokens |
| **DB Tables / Columns / Enums / Constraints** | `programs`, `programId`, `programWebinarDetails`, `programSpeakers`, `featuredProgramId`, `program_type`, `program_status`, `registrations_program_*` (`drizzle/schema.ts`, `supabase/schema.sql`) | **NO** | **High** | Keep unchanged in Phase 2; renaming requires destructive/complex live DDL migration (defer to Phase 4 if ever needed) |
| **tRPC Procedure Names** | `public.programs`, `public.program`, `admin.programs`, `admin.createProgram`, etc. (`server/routers.ts`) | **NO** | **High** | Keep unchanged in Phase 2 unless paired atomically with all callers; zero user visibility |
| **Storage Object Paths** | `site-images/programs/...` (`server/routers.ts:247`, `ImageField.tsx:11`) | **NO** | **Medium** | Existing uploaded URLs reference `site-images/programs/`; preserve folder key for existing assets |

---

## 12. Risk Assessment Matrix

### High Risk
1. **Live Database Drift (Templates, Rules, Settings, Programs):** Code changes alone will not rebrand existing rows in `emailTemplates`, `scheduledEmailRules`, `communityLinks`, `siteSettings`, or `programs` in Supabase.
2. **Database Schema / Merge-Tag Renames:** Renaming `programs`, `programId`, `featuredProgramId`, tRPC procedure keys, or `{{programTitle}}` merge tags in Phase 2 risks breaking live registrations, scheduled reminder cron jobs (`/api/cron/reminders`), and stored templates.
3. **`JetBrains Mono` Global Body Font Overflow:** Applying a monospace font (`JetBrains Mono`) to `body` increases character width ~25% over `DM Sans`, threatening wrapping/overflow in `SiteHeaderClient` mobile header, `Admin.tsx` fixed-track CSS grids (`grid-cols-[1.3fr_1.3fr_1fr_1.1fr_.9fr_auto]`), and form controls.
4. **Cohort `1.0` Routing & Slug Validation Conflict:** Current `slugSchema` (`/^[a-z0-9]+(?:-[a-z0-9]+)*$/` in `server/routers.ts:100`) and `slugify` (`ui.tsx:13`) reject dots (`.`), blocking `"1.0"` as a direct database slug; additionally, `/` must remain the platform homepage rather than becoming `/1.0`.

### Medium Risk
5. **Dual Public Base URL Fallbacks:** `https://the-next-minds.vercel.app` is hardcoded independently in `app/layout.tsx:13` and `server/_core/env.ts:14`. Unset `PUBLIC_APP_URL` causes wrong canonical/OG/sitemap/email URLs.
6. **Public URL Migration (`/programs` → `/cohorts` / `/1.0`):** Changing public URLs without `308` redirects and query-param compatibility (`?program=` + `?cohort=` in `Register.tsx`) breaks existing shared links and email links.
7. **Button Font Inheritance (`font: inherit` in `app/globals.css:225`):** Switching `body` to `JetBrains Mono` causes all buttons/CTAs to render in monospace unless `.ii-btn-primary`, `.ii-btn-secondary`, and CTA selectors explicitly set `Sora`.
8. **Client `localStorage` Key Renames:** Renaming `next-mind-theme` or `next-mind-general-email-recipients` without migration fallback resets stored user theme / admin recipient lists.
9. **Visual Assets Requiring Verification:** `public/preview.png` (OG/Twitter image across all pages) has not been visually confirmed free of old `"THE NEXT MIND"` artwork.

### Low Risk
10. **Copy, Metadata, Alt Text & Footer Updates:** Updating `THE NEXT MIND` / `Coach Jam Digital Solutions` / `JAM TO THE WORLD` strings across JSX, `server/seo.ts`, `share.ts`, `ProgramsAdmin`, `SiteAdmin`, `RemindersAdmin`, `InboxAdmin`, `AdminAccessGate`, `Auth.tsx`, and test suites.
11. **Legacy Email Hex Cleanup & Orphan Assets:** Replacing `#f6cf64` in `server/scheduled.ts:39` & `client/src/components/mail-composer/email.ts:40` and removing unused `client/src/assets/next-mind-brand.jpeg`.

---

## 13. Recommended Phase 2 Implementation Roadmap & Boundaries

### Strictly Included in Phase 2 (Identity, Naming, Cohorts Terminology, `/1.0` Routing & Typography)
1. **Central Brand & Domain Constants:** Update `server/seo.ts`, `server/_core/env.ts`, `app/layout.tsx`, `client/src/lib/share.ts`, `client/src/components/mail-composer/useAdminMail.tsx`, `client/src/components/mail-composer/email.ts`, `server/email.ts`, `server/programs.ts`, `server/routers.ts`.
2. **UI Brand & Organiser Migration:** Update `SiteHeaderClient.tsx`, `SiteHeader.tsx`, `BrandLogo.tsx`, `ShareSiteButton.tsx`, `RegistrationSuccess.tsx`, `app/page.tsx`, `app/partner/page.tsx`, `Auth.tsx`, `Admin.tsx`, `AdminAccessGate.tsx`, `AdminInviteClient.tsx`, `SiteAdmin.tsx`, `RemindersAdmin.tsx`, `InboxAdmin.tsx`, `package.json`, and remove `client/src/assets/next-mind-brand.jpeg`.
3. **Typography Migration (`next/font/google` + Tailwind v4 `@theme inline`):** Load `Space_Grotesk`, `JetBrains_Mono`, `Sora` in `app/layout.tsx`; configure `--font-display`, `--font-body`, `--font-cta` in `app/globals.css`; scope `Sora` to CTA classes/elements; tune `JetBrains Mono` sizing/spacing and audit Admin grids & mobile header for overflow.
4. **User-Facing `Programs` → `Cohorts` & `/1.0` Routing:**
   - Update all user-facing UI labels, page copy, CSV headers, and admin copy from `Programs`/`Program` to `Cohorts`/`Cohort`.
   - Introduce cohort routing (`/1.0` and `/cohorts` / `/cohorts/[slug]` per approved Option in Section 14), keep `/` as the **IDEATE & INNOVATE** homepage, add `308` compatibility redirects from `/programs` and `/programs/[slug]`, and support `?cohort=` + `?program=` in `Register.tsx`.
5. **Email Cleanup & Data Migration Script:** Replace legacy `#f6cf64` in email helpers, update `supabase/schema.sql` & `drizzle/seed_first_webinar.sql`, provide an idempotent SQL update script for existing `emailTemplates`, `scheduledEmailRules`, and `communityLinks` rows, and update `server/seo.test.ts` + `server/programs.test.ts`.

### Strictly Excluded (Deferred to Phase 3 & Phase 4)
- **Phase 3:** Full landing page visual redesign, layout restructuring, new cohort marketing sections, or product feature expansion.
- **Phase 4:** Migrating database tables/columns (`programs` → `cohorts`), auth, or storage to Aurelith's shared Supabase project.

---

## 14. Final Audit Conclusion & Unanswered Architectural Questions

The codebase is cleanly structured for a **low-disruption Phase 2 Identity & Brand Migration** provided that database table/column names, tRPC procedure names, and `{{program*}}` email merge tags remain untouched until Phase 4, and existing database text rows (`emailTemplates`, `scheduledEmailRules`, `communityLinks`) receive a targeted data migration.

Before beginning Phase 2 implementation, please confirm these **6 architectural decisions**:

1. **Cohort `1.0` Data Model (`/1.0`):** Is **Ideate & Innovate 1.0** a single flagship record in `programs` (so `/1.0` renders one cohort detail/registration view directly), or is `1.0` a cohort/edition container that groups **multiple** sessions/webinars/workshops under `/1.0`?
2. **Canonical Public Catalog Route:** Alongside `/1.0`, should the cohort directory live at `/cohorts` and `/cohorts/[slug]` (with `/programs` and `/programs/[slug]` permanently redirecting via `308`), or should `/programs` be removed completely after redirect?
3. **Canonical Production Domain:** Should fallback `PUBLIC_APP_URL` / `DEFAULT_HERO_IMAGE_URL` default to `https://iai.aurelith.dev`, `https://iandi.vercel.app` (or exact casing), or another canonical domain?
4. **Approved Platform Description & Tagline:** Confirm exact copy replacing `"AI FOR STUDENTS"`, `"Your next move starts with AI."`, and `"Learn. Create. Build."` across `app/layout.tsx`, `app/page.tsx`, `server/seo.ts`, `share.ts`, and `EMAIL_BRANDING`.
5. **Legacy Speaker Record (`Coach Jam`):** In `server/db.ts:155` and `drizzle/seed_first_webinar.sql:20`, should `Coach Jam` (`"The AI User"`) remain as an individual speaker record or be updated/removed?
6. **OG Preview Image (`public/preview.png`):** Confirm whether `public/preview.png` (`1200×630`) already uses `IDEATE & INNOVATE` artwork or needs replacement in Phase 2.
