# Phase 2 --- Identity & Brand Migration

**Project:** Ideate & Innovate\
**Repository:** `coachjam/IdeateAndInnovate`\
**Phase:** 2 of 4\
**Status:** Specification for review and approval\
**Predecessor:** Phase 1 --- Native Next.js App Router Reconstruction
(completed)\
**Next phase:** Phase 3 --- Website Redesign & Product Restructuring

------------------------------------------------------------------------

## 1. Purpose

Phase 2 migrates the existing website from its former **THE NEXT MIND**
identity to the permanent **IDEATE & INNOVATE** platform identity.

This is an identity and brand migration, not a website redesign, product
rebuild, or database restructuring exercise.

The existing audit, `identity-audit.md`, is the discovery baseline. The
implementation agent must use it alongside a fresh inspection of the
current repository. The audit is informative, but the current codebase
is the source of truth if it has changed since the audit was produced.

### Primary outcome

When Phase 2 is complete, the existing application should consistently
present itself as **IDEATE & INNOVATE**, while retaining its current
page structure, user journeys, and working functionality unless a
narrowly scoped compatibility change is essential to the identity
migration.

The new identity must be established cleanly enough that Phase 3 can
redesign and extend the product without having to repeat the brand
migration.

------------------------------------------------------------------------

## 2. Product identity

### 2.1 Permanent platform identity

-   **Product / platform name:** IDEATE & INNOVATE
-   **Short form:** I&I
-   **Organising organisation:** Aurelith
-   **Former platform identity:** THE NEXT MIND
-   **Former organisation references:** Coach Jam Digital Solutions /
    Coach Jam, where used as the platform organiser or business
    identity.

The website is the permanent Ideate & Innovate platform. It is not a
one-off event microsite and must not be renamed to a particular year.

### 2.2 Edition naming

Individual editions belong under the permanent platform identity:

-   Ideate & Innovate 1.0
-   Ideate & Innovate 2.0
-   Ideate & Innovate 3.0
-   Future editions as created

Do not hardcode a particular edition as the permanent website identity.

### 2.3 Organiser versus individual identity

Aurelith is the organiser of Ideate & Innovate.

Do not blindly replace every occurrence of "Coach Jam" or "JAM" with
"Aurelith". Some occurrences may identify an individual speaker, author,
contributor, account, GitHub owner, or historical record rather than the
former organiser identity.

Classify each occurrence by context before changing it. Preserve
legitimate personal attribution and historical records.

### 2.4 Brand language and copy

Use **IDEATE & INNOVATE** consistently for the product name and
**Aurelith** for the organiser.

Do not invent a new tagline, mission statement, event promise, dates,
statistics, partnership claim, or marketing copy during this phase.

Where old copy is inseparable from the former identity and no approved
replacement wording is available:

1.  Replace only the obsolete identity wording with a neutral, accurate
    I&I reference where the meaning remains clear; or
2.  Flag the exact copy for owner review in the implementation report.

Do not create unsupported claims or rewrite entire sections as part of
the rename.

------------------------------------------------------------------------

## 3. Scope of work

### 3.1 Included

The agent must inspect and update, where applicable:

1.  User-facing product name and brand references.
2.  Header, navigation, footer, logo usage and favicon references.
3.  Page titles, descriptions, Open Graph and social metadata.
4.  Browser title templates and application metadata.
5.  User-facing references to the former "Programs" terminology,
    changing the platform navigation/labels to **Cohorts** where they
    refer to the public edition directory.
6.  Typography implementation and reusable font tokens.
7.  Brand-related CSS variables and theme references that are clearly
    part of the former identity.
8.  Email templates and user-facing email identity, without changing
    email delivery architecture or campaign functionality.
9.  Relevant default settings and seed content that appear to users,
    with safe treatment of existing persisted data.
10. Legacy platform domain references, subject to the domain rules in
    Section 8.
11. Obsolete identity assets that are demonstrably unused, subject to
    the asset rules in Section 9.
12. Documentation and environment examples that explicitly describe the
    old platform identity.

### 3.2 Explicitly excluded

Do not perform any of the following in Phase 2:

-   Full visual redesign or layout restructuring.
-   Rewriting page content or user journeys beyond necessary identity
    terminology.
-   Adding new pages or product features.
-   Building student accounts, login flows, participant portals, or an
    LMS.
-   Implementing gallery management or public cohort galleries.
-   Implementing certificate generation, certificate downloads, or
    certificate verification.
-   Implementing "Get DP" or other participant services.
-   Building or expanding email campaign, automation, or messaging
    features.
-   Introducing a new event/session management system.
-   Building the final cohort data model or implementing dynamic cohort
    management.
-   Replacing the existing database architecture.
-   Renaming database tables, columns, enums, indexes, or persistent
    identifiers just to make their names match the new brand.
-   Migrating to a shared Aurelith Supabase project.
-   Changing authentication, authorization, storage providers, or
    deployment architecture.
-   Removing working functionality merely because it originated in the
    former application.
-   Performing unrelated dependency upgrades or broad refactoring.

These items may be evaluated in Phase 3 or Phase 4.

------------------------------------------------------------------------

## 4. Preserve the existing application

Phase 1 reconstructed the application around the native Next.js App
Router. Phase 2 must preserve that architecture.

The agent must not reintroduce the previous hybrid routing architecture
or change the application framework.

Preserve, unless a specific identity-related compatibility issue
requires a minimal change:

-   Existing page hierarchy and page layouts.
-   Existing routes and working navigation.
-   Existing registration and form behaviour.
-   Existing admin capabilities.
-   Existing authentication and permissions.
-   Existing API and tRPC behaviour.
-   Existing database access and persistence.
-   Existing email delivery and template processing.
-   Existing image and file handling.
-   Existing integrations and environment-variable contracts.
-   Existing responsive behaviour and accessibility.

Do not interpret "Programs → Cohorts" as permission to rebuild the
programme/edition domain model in this phase. This phase changes
public-facing terminology and identity only. Any underlying model
mismatch must be documented for Phase 3/4 planning.

------------------------------------------------------------------------

## 5. Public terminology: Programs → Cohorts

The public-facing concept should be called **Cohorts**, not
**Programs**, where the existing interface is referring to the editions
of Ideate & Innovate.

Examples:

-   Navigation label: `Programs` → `Cohorts`
-   Relevant public section heading: `Programs` → `Cohorts`
-   Relevant calls to action and empty states should use cohort
    terminology where appropriate.
-   Relevant page breadcrumbs and user-facing descriptions should use
    cohort terminology.

### Compatibility requirements

The existing audit identified a database-backed `programs` model,
program-related API procedures, registration references, and other
persistent identifiers.

Do not rename or delete these internal structures in Phase 2 merely to
make the code terminology look consistent.

In particular, do not casually rename:

-   `programs` database table
-   `programId` or related database fields
-   `programWebinarDetails`
-   `programSpeakers`
-   `program_type` and `program_status`
-   Existing tRPC procedures and API contracts
-   Existing registration relationships
-   Existing email merge tags such as `{{programTitle}}`
-   Existing storage paths such as `site-images/programs/`

Internal names may remain temporarily for compatibility. If a
public-facing label is backed by an internal `programs` record, the
user-facing interface can say "Cohort" without forcing a schema
migration.

Where internal naming leaks into visible text, fix the visible text
without changing the persistent contract.

### Routes

Do not introduce a complete new cohort routing/data architecture in this
phase.

The existing routes must continue to work. If a simple public route
alias or redirect is required to support the new terminology, document
the exact change and preserve backward compatibility.

Do not assume that `/cohorts/[slug]`, `/1.0`, or `/verify/1.0` must be
fully implemented during Phase 2. The final route strategy and dynamic
cohort model belong to the later product restructuring and architecture
work.

The permanent platform homepage remains `/`. Do not redirect `/` to an
edition-specific route.

------------------------------------------------------------------------

## 6. Typography system

Implement the following typography roles consistently, with reusable CSS
variables or equivalent design tokens.

  Font             Role
  ---------------- ----------------------------------------
  Space Grotesk    Brand identity, headings, display text
  JetBrains Mono   Body and supporting copy
  Sora             CTA text

### Requirements

1.  Load the required font families and the appropriate weights.
2.  Define reusable font tokens in the global design system.
3.  Apply Space Grotesk to headings and display roles.
4.  Apply JetBrains Mono to body/supporting copy as specified.
5.  Apply Sora to CTA labels and button text.
6.  Ensure buttons, links styled as buttons, form controls, navigation
    controls and interactive elements use the intended typography rather
    than inheriting an accidental font.
7.  Review the mobile layout carefully. JetBrains Mono can occupy more
    horizontal space than proportional fonts; prevent avoidable
    wrapping, clipping, and overflow.
8.  Preserve readable line lengths, line heights, contrast, and
    accessible text sizing.
9.  Do not use font changes as an excuse to redesign components or
    change the visual hierarchy.

### Existing special cases

-   Keep transactional email typography email-client-safe. Do not assume
    web fonts will render reliably in email clients.
-   Preserve scoped mail-composer typography unless a clearly visible
    former-brand font reference must be updated.
-   Preserve any intentionally distinct typography in code samples or
    technical content.
-   Avoid loading duplicate font files or leaving obsolete font imports
    behind.

------------------------------------------------------------------------

## 7. Brand assets and visual identity

Inspect the existing assets before replacing anything.

The audit reported that assets such as `public/logo.png`,
`public/logo-master.png`, and `public/favicon.png` may already represent
I&I. Verify the actual files and their usage rather than replacing them
automatically.

### Requirements

-   Use the approved I&I logo assets already present in the repository
    where suitable.
-   Ensure header, footer, favicon, metadata and other brand placements
    use the correct I&I asset.
-   Preserve image quality, aspect ratio, transparency and intended logo
    variants.
-   Do not put the logo inside a new circular frame or alter its
    proportions unless that is already part of the approved
    asset/design.
-   Do not invent a new logo or generate replacement brand artwork
    during this phase.
-   Do not change the overall colour system unless a specific token or
    asset is clearly a leftover from the former brand and an approved
    I&I replacement is available.
-   Do not make broad visual styling changes.

### Asset cleanup

The audit identified a possible orphan asset,
`client/src/assets/next-mind-brand.jpeg`.

Before deleting any old asset:

1.  Search all source, CSS, metadata, build and runtime references.
2.  Confirm whether it is imported, served, referenced dynamically, or
    used in documentation.
3.  Remove it only if it is demonstrably unused and safe to delete.
4.  Record the reason in the report.

Do not delete assets merely because their filenames contain "next-mind".

------------------------------------------------------------------------

## 8. Domains, URLs and environment configuration

The audit identified the old Vercel domain `the-next-minds.vercel.app`
in application metadata/environment fallback code.

The final canonical production domain has not yet been confirmed.

### Requirements

-   Search for all hardcoded occurrences of the old domain.
-   Identify whether each occurrence is used for canonical metadata,
    Open Graph URLs, email links, redirects, environment fallbacks, or
    documentation.
-   Do not invent or assume a new production domain.
-   Do not replace the old domain with a guessed domain.
-   Prefer the existing environment-variable/configuration pattern for
    the canonical site URL.
-   If the canonical URL is not configured, preserve a safe development
    fallback and document the exact production configuration required.
-   Do not break preview deployments or local development.
-   Do not change DNS, Vercel project domains, deployment aliases, or
    external provider settings in this phase.
-   Do not create redirects to an unconfirmed domain.

The implementation report must list every remaining occurrence of the
old domain and explain whether it is intentionally retained or still
requires owner input.

------------------------------------------------------------------------

## 9. Email identity and persisted content

The audit found legacy identity strings in email templates, scheduled
email code, settings and other user-facing content.

Update the product identity in email headers, visible template copy,
sender display names, footers and other user-facing branding where these
values are controlled by the application.

### Preserve email compatibility

Do not change:

-   Email provider integration.
-   Sending logic.
-   Template variable contracts.
-   Scheduled-email execution semantics.
-   Existing registration/recipient relationships.
-   Existing unsubscribe or compliance behaviour.
-   Existing merge tags solely to rename their internal terminology.

For example, an existing merge tag such as `{{programTitle}}` may remain
an internal template contract even if the visible email says "Cohort".

### Database-backed content

The audit indicates that existing persisted records may exist in
tables/settings such as `siteSettings`, `emailTemplates`,
`scheduledEmailRules`, `communityLinks`, `programs`, and `speakers`.

The agent must determine which visible identity values come from:

-   Source-code defaults or seed values.
-   Existing persisted database records.
-   Admin-editable settings.
-   Environment variables.

Do not assume changing a code default updates existing database records.
Do not run destructive updates or broad SQL replacements.

If existing live records need owner-approved updates, provide a precise,
non-destructive migration/update plan in the report. Do not execute that
plan without explicit approval.

Preserve historical records and individual speaker identities.

------------------------------------------------------------------------

## 10. Internal identifiers and compatibility policy

The audit found many occurrences of old naming in internal identifiers,
storage paths, API contracts, local storage keys and other code.

Classify references into these categories:

1.  **Visible product identity:** must be migrated.
2.  **User-facing terminology:** must be migrated where it refers to
    cohort editions.
3.  **Internal implementation identifiers:** preserve unless a safe
    compatibility migration is explicitly approved.
4.  **Persistent browser storage keys:** preserve or implement a safe
    read-old/write-new compatibility strategy; do not silently strand
    existing user data.
5.  **Database/API contracts:** preserve.
6.  **Historical attribution and personal identity:** preserve where
    accurate.
7.  **Unused legacy artifacts:** remove only after proving they are
    unused.

Do not perform a global find-and-replace across the repository.

Do not change `__tnm*`, `nm-selected-programs`, or similar persistent
keys without documenting the compatibility implications and providing a
safe migration strategy. A brand rename should not unexpectedly erase
selected items or other saved browser state.

------------------------------------------------------------------------

## 11. Required implementation workflow

The agent must follow this sequence.

### Step 1 --- Reinspect

-   Read `identity-audit.md`.
-   Inspect the current repository and confirm whether the audit
    findings still match.
-   Identify changes made since the audit.
-   Produce a concise implementation checklist grouped by area.

### Step 2 --- Classify references

For every legacy identity occurrence, classify it as visible branding,
public terminology, internal identifier, persisted content, historical
attribution, external configuration, or unused asset.

Do not blindly replace ambiguous occurrences.

### Step 3 --- Implement the identity migration

-   Apply the I&I identity consistently.
-   Apply the typography system.
-   Update public terminology from Programs to Cohorts where it refers
    to editions.
-   Update safe metadata and email branding.
-   Preserve functionality and compatibility.

### Step 4 --- Verify

Run the checks available in the repository, including as applicable:

-   TypeScript/type checking.
-   Linting.
-   Production build.
-   Existing automated tests.
-   Route smoke tests.
-   Search for remaining legacy brand references.
-   Responsive checks for typography and navigation.
-   Verification of logo, favicon and metadata references.
-   Verification that registration and admin flows still operate as
    before.

Do not claim a test passed unless it was actually run and its result was
observed.

If a browser-based visual test is unavailable, state that clearly.

### Step 5 --- Report and stop

Create `phase2-implementation-report.md` at the repository root.

The report must include:

1.  Summary of changes.
2.  Files created, modified and removed.
3.  Identity references migrated.
4.  Public terminology changes.
5.  Typography and asset changes.
6.  Metadata/domain changes and any unresolved domain configuration.
7.  Email changes and persisted-content risks.
8.  Internal identifiers intentionally preserved.
9.  Compatibility decisions.
10. Commands/tests run and exact outcomes.
11. Remaining old-brand references, with reasons.
12. Known limitations and owner decisions required.
13. Confirmation that no Phase 3 redesign or Phase 4 migration was
    performed.

Stop after the report. Do not proceed to Phase 3.

------------------------------------------------------------------------

## 12. Acceptance criteria

Phase 2 is complete only when all applicable criteria below are
satisfied.

### Identity

-   [ ] The platform consistently identifies itself as **IDEATE &
    INNOVATE**.
-   [ ] Aurelith is correctly identified as the organiser where
    organiser attribution appears.
-   [ ] Individual speaker and personal identities have not been
    incorrectly replaced.
-   [ ] No obsolete THE NEXT MIND branding remains in active user-facing
    surfaces, except documented items requiring owner input.

### Terminology

-   [ ] Public navigation and edition-directory terminology use
    **Cohorts** where appropriate.
-   [ ] Internal database/API contracts have not been casually renamed.
-   [ ] Existing registration functionality remains compatible.

### Typography

-   [ ] Space Grotesk is implemented for headings/display.
-   [ ] JetBrains Mono is implemented for body/supporting copy.
-   [ ] Sora is implemented for CTA text.
-   [ ] Buttons and form controls do not accidentally inherit an
    inappropriate font.
-   [ ] Mobile layouts remain usable without typography-induced
    overflow.

### Assets and metadata

-   [ ] Correct I&I logo and favicon assets are used.
-   [ ] Metadata identifies the platform as Ideate & Innovate.
-   [ ] No unconfirmed production domain has been invented.
-   [ ] Old assets are removed only after usage checks.

### Functionality and compatibility

-   [ ] Existing routes and page structure remain intact.
-   [ ] Registration and admin flows remain intact.
-   [ ] Existing API/database contracts remain intact.
-   [ ] Existing email delivery behaviour remains intact.
-   [ ] Existing persistent browser data is not silently invalidated.
-   [ ] No LMS, participant portal, gallery, certificate, or other
    deferred feature has been introduced.

### Delivery

-   [ ] `phase2-implementation-report.md` exists at the repository root.
-   [ ] Actual test/build results are recorded.
-   [ ] Remaining issues and owner decisions are explicit.
-   [ ] The agent has stopped without beginning Phase 3.

------------------------------------------------------------------------

## 13. Phase boundaries

This phase must remain separate from the following work.

### Phase 3 --- Website Redesign & Product Restructuring

Phase 3 will evaluate the public website and admin experience page by
page. It will decide what to retain, redesign, remove, consolidate or
introduce.

Potential future capabilities include cohort-specific galleries,
certificate issuance and verification, participant services such as "Get
DP", and improved email/registration workflows. These are not
implementation requirements for Phase 2.

The future product direction is an event/cohort information and
administration platform, not a conventional Learning Management System.
Do not introduce student accounts, course progression, lesson tracking
or compulsory per-session logins without a separate explicit product
decision.

### Phase 4 --- Shared Aurelith Supabase Integration

Phase 4 will address the approved database and infrastructure
architecture, including any required schema design, authentication,
permissions, storage integration, data migration and shared Aurelith
infrastructure.

Do not perform that migration in Phase 2.

------------------------------------------------------------------------

## 14. Final instruction to the implementation agent

Perform a careful, compatibility-conscious identity and terminology
migration only.

**Change the identity, not the product experience.**

Do not redesign pages, invent features, restructure the database, or
make assumptions about the final canonical domain.

Use the existing audit as a guide, inspect the current code before
editing, preserve working behaviour, verify the result, write
`phase2-implementation-report.md`, and stop.
