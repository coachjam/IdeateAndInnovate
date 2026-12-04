# PHASE 1 --- NATIVE NEXT.JS ARCHITECTURE RECONSTRUCTION

**Project:** Ideate & Innovate\
**Repository:** `coachjam/IdeateAndInnovate`\
**Specification status:** Implementation specification\
**Phase:** 1 of 4\
**Primary objective:** Reconstruct the existing application around
native Next.js App Router architecture while preserving its current
product behaviour, features, data contracts, and visual experience.

------------------------------------------------------------------------

## 1. Executive direction

Phase 1 is a controlled architectural reconstruction. It is not a
cosmetic migration, a product redesign, a rebrand, or a database
migration.

The current application runs on Next.js, but the audit describes it as
an SPA architecture wrapped by thin App Router pages. Most page
implementations are client-only, routing is handled through a Wouter
compatibility layer, and API requests are forwarded through an
Express-to-Next bridge.

The objective is to make Next.js the actual application framework:

-   Use the App Router as the sole page-routing system.
-   Use React Server Components by default.
-   Use Client Components only where browser state, hooks, event
    handlers, or interactive UI require them.
-   Use native Next.js Route Handlers for HTTP endpoints.
-   Retain tRPC as the application's typed API contract while replacing
    its Express transport with a native Next.js-compatible adapter.
-   Use native Next.js metadata and not-found handling.
-   Establish clear server/client and application/data boundaries.
-   Improve security and reliability where directly necessary to
    complete the reconstruction.
-   Preserve existing functionality, user journeys, content, visual
    design, and data contracts.

**The success criterion is not the number of files moved or deleted. It
is a genuinely native Next.js architecture with no loss of existing
behaviour.**

## 2. Scope and non-negotiable boundaries

### 2.1 Included in Phase 1

1.  Native App Router reconstruction.
2.  Replacement of Wouter routing with Next.js navigation.
3.  Replacement of the Express bridge with native Route Handlers and
    appropriate Next.js adapters.
4.  Server/Client Component boundary refactoring.
5.  Server-side data loading for appropriate public pages.
6.  Native metadata, canonical URLs, robots and sitemap handling.
7.  Correct dynamic-route not-found behaviour.
8.  Server-side protection for admin-only operations and pages.
9.  Safer database connection and development mock-store behaviour.
10. Critical security corrections that are necessary for a safe
    architecture.
11. Internal modularisation where needed to make the new architecture
    maintainable.
12. Tests, build validation, route smoke tests, and a final migration
    report.

### 2.2 Explicitly excluded from Phase 1

Do not perform any of the following:

-   Do not rebrand or rename the product, programme, organisation, or
    visible identity.
-   Do not replace existing branding, logos, copy, images, colour
    tokens, typography, or design language.
-   Do not redesign the homepage, programme pages, registration flow,
    authentication screens, contact pages, partner pages, or admin
    interface.
-   Do not remove, add, consolidate, or redefine product pages as a
    product-strategy exercise.
-   Do not change the current programme naming or introduce new
    year-based naming.
-   Do not migrate the database to the shared Aurelith Supabase project.
-   Do not rename database tables, columns, enums, schemas, storage
    buckets, or existing API procedures for Aurelith conventions.
-   Do not perform a production data migration.
-   Do not replace the current database provider or ORM as part of an
    unrelated technology refresh.
-   Do not convert all tRPC mutations into Server Actions.
-   Do not remove features because they appear old, unused,
    inconvenient, or visually inconsistent.
-   Do not make broad dependency upgrades unrelated to the migration.
-   Do not make a blanket move of the repository into a `src/` directory
    merely for stylistic consistency.

Phase 1 may improve the internal implementation of a feature where
required by the architecture, but its externally observable behaviour
and existing data contracts must remain compatible.

## 3. Architecture decisions

These decisions are approved constraints for implementation.

### 3.1 Routing

-   Next.js App Router becomes the only page-routing system.
-   Replace Wouter navigation, route matching, route parameters, and
    navigation helpers with the appropriate Next.js APIs.
-   Use `next/link` for links and `next/navigation` for navigation,
    pathname, search parameters, redirects, and not-found handling.
-   Remove the Wouter compatibility layer only after every import and
    route dependency has been migrated and verified.
-   Preserve all existing public route paths and dynamic route semantics
    unless a route is demonstrably broken and a compatible correction is
    required.

### 3.2 Server and Client Components

-   Server Components are the default.
-   Do not add `"use client"` to an entire route simply because one
    small part of the page is interactive.
-   Split interactive controls, forms, browser-only state, and
    event-driven elements into focused Client Components.
-   Keep data fetching, privileged operations, authentication checks,
    and secrets on the server.
-   Never import server-only modules into Client Components.
-   Do not access `window`, `document`, `localStorage`, `navigator`, or
    other browser-only APIs during server rendering.
-   Preserve client-side functionality, including form validation, theme
    switching, menus, notifications, registration selections, and admin
    interactions.
-   Use `server-only` markers where appropriate to protect server-only
    modules.

### 3.3 API architecture

-   Retain tRPC and its current procedure contracts.
-   Replace the Express transport with a Next.js-compatible tRPC fetch
    adapter or another officially supported native integration
    appropriate to the installed tRPC version.
-   Preserve existing procedure names, input/output schemas,
    authentication context, error semantics, and client query behaviour.
-   Implement non-tRPC endpoints as explicit native Route Handlers.
-   Avoid a catch-all route that simply forwards every request to
    Express.
-   Do not retain Express solely as a transport shim after all required
    endpoints have been migrated.
-   If a small library remains useful for a specific non-HTTP purpose,
    justify it rather than removing it automatically.

### 3.4 Repository structure

-   Keep the current top-level `app/`, `client/`, and `server/`
    structure initially.
-   Organise code by responsibility within that structure.
-   A move into `src/` is not a Phase 1 objective.
-   Move or rename individual files only where the new architecture
    makes it necessary.
-   Avoid duplicate implementations and temporary compatibility layers
    that remain indefinitely.

### 3.5 Data access

-   Keep the existing Drizzle/PostgreSQL schema, tables, enums, and data
    model unchanged in Phase 1.
-   Retain existing data relationships and application-level contracts.
-   Server Components may call server-side data services directly where
    appropriate.
-   Browser-facing and external API operations should continue to use
    the retained tRPC contract or explicit Route Handlers.
-   Do not expose database credentials, service-role keys, or privileged
    data access to the browser.
-   Keep database access behind server-only modules.
-   Improve connection lifecycle and error handling without introducing
    an unrelated database redesign.

## 4. Target application architecture

The exact file layout may be adapted after inspecting the repository,
but the architecture must establish these responsibilities.

### 4.1 App Router

The `app/` directory owns:

-   Route segments and layouts.
-   Server-rendered page composition.
-   Route-level loading and error boundaries where appropriate.
-   Metadata generation.
-   Native not-found behaviour.
-   Route Handlers for HTTP endpoints.
-   Native robots and sitemap metadata routes.

Existing routes to preserve include:

-   `/`
-   `/programs`
-   `/programs/[slug]`
-   `/register`
-   `/partner`
-   `/contact`
-   `/auth`
-   `/auth/signup/[token]`
-   `/admin`
-   `/admin/invite/[token]`

Preserve any additional routes discovered during implementation. Do not
assume the list above is exhaustive.

### 4.2 Server application layer

Create or refine server-only modules for:

-   Database access and repositories.
-   Authentication and session validation.
-   Authorisation and role checks.
-   Public page data services.
-   Registration operations.
-   Programme and speaker management.
-   Contact and partnership submissions.
-   Email delivery and templates.
-   File and media storage.
-   Notifications and scheduled jobs.
-   tRPC context and router integration.

Keep business logic out of React components and HTTP transport handlers
wherever practical.

### 4.3 Client application layer

Client Components should own only the browser-side responsibilities they
need, such as:

-   Interactive menus and navigation controls.
-   Theme preference controls.
-   Forms requiring client-side interaction.
-   Registration selection state.
-   Admin tabs, tables, editors, and interactive management tools.
-   Email composer interactions.
-   Notifications and browser APIs.
-   Other controls that genuinely require client-side state.

Do not turn every page into a Client Component just to preserve the old
SPA structure.

## 5. Route-by-route migration requirements

### 5.1 Homepage `/`

-   Preserve current content, layout, assets, animations, theme
    behaviour, and responsive behaviour.
-   Move suitable initial data loading to the server.
-   Keep only genuinely interactive sections client-side.
-   Implement page-specific metadata using the Next.js Metadata API.
-   Do not redesign or rewrite marketing copy.

### 5.2 Programme catalogue `/programs`

-   Preserve programme listing behaviour, filters, links, and content.
-   Load suitable initial catalogue data on the server.
-   Keep interactive filtering or selection client-side where required.
-   Provide accurate metadata.

### 5.3 Programme detail `/programs/[slug]`

-   Load the requested programme using server-side data access where
    appropriate.
-   Generate route-specific metadata.
-   Use `notFound()` when the requested slug does not exist.
-   A nonexistent programme must return a genuine 404, not a 200
    soft-404.
-   Preserve existing detail-page content and interactions.

### 5.4 Registration `/register`

-   Preserve the complete registration journey.
-   Preserve multi-program selection and any query-string behaviour.
-   Preserve country/class-level cascading fields and validation.
-   Preserve submission semantics, confirmation behaviour, and existing
    backend contracts.
-   Do not change registration eligibility, review, or acceptance
    policy.
-   Keep browser-dependent selection persistence in a Client Component
    or a suitable client-side state layer.
-   Ensure server rendering does not assume browser storage exists.

### 5.5 Authentication `/auth` and `/auth/signup/[token]`

-   Preserve existing login, signup, invitation, session, cookie, and
    redirect behaviour.
-   Keep password verification and token operations server-only.
-   Validate invitation tokens on the server.
-   Preserve intended public access to invitation redemption.
-   Do not accidentally apply an admin-only page gate to a
    signup/invitation route.

### 5.6 Admin `/admin`

-   Preserve the existing admin dashboard and its current tabbed user
    experience.
-   Do not redesign or split the dashboard into separate routes during
    Phase 1.
-   Modularise its implementation internally where useful.
-   Enforce authentication and authorisation on the server, not merely
    by hiding client UI.
-   Protect every admin data operation independently of page-level
    access.
-   Preserve programme, speaker, registration, site, email, inbox,
    account, and team management features discovered in the audit.

### 5.7 Admin invitation `/admin/invite/[token]`

-   Preserve invitation acceptance and redemption.
-   This route must not inherit a blanket admin-only layout gate that
    prevents an invited user from accessing it before becoming an admin.
-   Validate token state and permissions on the server.
-   Make token redemption and account/role assignment atomic where the
    existing database design safely supports it.

### 5.8 Contact and partnership routes

-   Preserve forms, validation, success/error states, inbox behaviour,
    and email notifications.
-   Preserve all existing submission contracts.
-   Move privileged operations to server-only modules or Route Handlers.

### 5.9 Robots and sitemap

-   Replace legacy Express/SEO-file injection with native Next.js
    metadata routes, such as `app/robots.ts` and `app/sitemap.ts`, where
    appropriate.
-   Use the real public base URL from a validated environment
    configuration.
-   Do not depend on `dist/public/index.html` or a Vite-generated HTML
    document.

## 6. Native Route Handler migration

Inventory every endpoint currently served through Express, the catch-all
bridge, storage routes, SEO routes, or other custom handlers.

Create a migration matrix before changing endpoint implementations. For
each endpoint, document:

-   Existing URL and HTTP method.
-   Existing authentication/authorisation behaviour.
-   Input and output format.
-   Existing consumers.
-   Replacement Route Handler path.
-   Compatibility requirements.
-   Test coverage.

Migrate all required endpoint categories, including:

-   tRPC transport.
-   Local authentication and session endpoints.
-   Cron and scheduled reminder endpoints.
-   File/media storage endpoints.
-   Any existing robots/sitemap endpoints that are not replaced by
    metadata files.
-   Other endpoints discovered in the repository.

Route Handlers must:

-   Use the Web Request/Response APIs.
-   Validate input.
-   Apply authentication and authorisation where required.
-   Return intentional status codes and structured errors.
-   Avoid leaking secrets or internal stack traces.
-   Use the correct caching behaviour; private or user-specific
    responses must not be publicly cached.
-   Preserve compatibility with current clients unless a coordinated
    internal change is demonstrably necessary.

After migration and verification, remove the Express bridge and obsolete
transport code. Do not delete the bridge before every dependent endpoint
has a working replacement.

## 7. Authentication, authorisation, and security

The audit identified security weaknesses. Address the following as part
of Phase 1 where relevant to the migrated architecture.

### 7.1 Secret handling

-   Remove insecure hardcoded fallback JWT secrets such as
    `development-only-change-me`.
-   Require a strong configured secret in production.
-   Fail closed when required production secrets are missing or invalid.
-   Do not silently generate a different secret on every process start.
-   Do not expose server secrets through public environment variables or
    client bundles.
-   Provide clear environment-variable validation and safe startup
    errors.

### 7.2 Database fallback behaviour

-   Production must never silently switch to an in-memory mock database
    when PostgreSQL is unavailable.
-   Production database failure must be explicit and fail closed.
-   An ephemeral in-memory store may be enabled only through an explicit
    development-only opt-in, for example `ALLOW_MEMORY_DB=true`, with a
    clear warning that data is temporary.
-   Do not let a transient initial connection failure permanently latch
    the application into mock mode.
-   Do not let the mock store masquerade as persistent production
    storage.
-   Keep tests deterministic through explicit test fixtures or test
    database configuration.

### 7.3 Admin protection

-   Authenticate and authorise admin requests on the server.
-   Protect tRPC procedures and Route Handlers, not just the admin page.
-   Do not rely on client-side redirects or hidden buttons as security
    controls.
-   Preserve least-privilege access for invitation redemption and other
    intentionally public flows.

### 7.4 Invitation redemption

-   Where safely supported by the current schema, perform token
    consumption and account/role assignment within a database
    transaction.
-   Prevent the same invitation token from being redeemed more than
    once.
-   Preserve existing invitation expiry and validation semantics.
-   Do not change the role model without a documented requirement.

### 7.5 Email and HTML safety

-   Sanitize untrusted HTML on the server before it is sent or rendered
    in privileged contexts.
-   Do not rely exclusively on client-side sanitization.
-   Preserve legitimate email formatting and attachment behaviour.
-   Keep provider credentials server-only.

### 7.6 Cron endpoints

-   Preserve existing scheduled-task behaviour.
-   Validate cron authorisation secrets securely.
-   Avoid exposing secrets in query strings where a compatible
    header-based mechanism can be used.
-   If compatibility requires a transition period, document it and avoid
    logging secret values.

### 7.7 General security

-   Validate untrusted input at the server boundary.
-   Keep storage permissions and ownership checks server-side.
-   Avoid unsafe redirects.
-   Do not leak sensitive data through error messages.
-   Review cookie security attributes and session expiry without
    unexpectedly logging out existing users.
-   Do not weaken existing security controls to make the migration
    easier.

## 8. Database and Supabase boundary

Phase 1 is not the shared Aurelith Supabase migration.

The current Drizzle/PostgreSQL schema and data must remain compatible.

Allowed in Phase 1:

-   Improve server-only database module boundaries.
-   Improve connection handling and error reporting.
-   Add or correct transactions for existing operations where safe.
-   Improve test isolation.
-   Remove unsafe production mock fallback behaviour.
-   Document existing database dependencies and migration prerequisites.

Not allowed in Phase 1:

-   Changing table, column, enum, or schema names.
-   Creating a new Aurelith database schema.
-   Connecting to a different shared Supabase project.
-   Changing production database credentials.
-   Rewriting all database queries for a new provider.
-   Applying a destructive migration.
-   Changing RLS policies as a substitute for the planned Phase 4
    security design.
-   Deleting existing data or historical migrations.

The Phase 1 report must identify what Phase 4 will need to migrate, but
must not perform that migration.

## 9. Visual and interaction preservation

The application must retain its current visual identity during Phase 1.

Preserve:

-   Existing logos and image assets.
-   Existing page layouts and visual hierarchy.
-   Existing typography and spacing.
-   Existing dark and light modes.
-   Existing theme tokens, including `--ii-logo-gradient` and
    `--ii-ice-blue-gradient`.
-   Existing white and other established design-system colours.
-   Responsive behaviour.
-   Header menu and theme icon behaviour.
-   Logo proportions and sizing, including mobile behaviour.
-   Existing animations and interactive states.

Do not use the architectural migration as an opportunity to redesign the
interface.

Any unavoidable visual difference caused by a framework boundary change
must be documented, tested, and corrected before Phase 1 is considered
complete.

## 10. Legacy infrastructure and dependency cleanup

The audit identified Wouter, Express transport infrastructure, SEO
injection code, legacy storage integrations, unused dependencies, and
unused UI components.

Cleanup must be evidence-based.

Before removing a package or file:

1.  Search all imports and dynamic references.
2.  Check scripts, build configuration, tests, and runtime usage.
3.  Confirm the replacement implementation works.
4.  Run relevant tests and build checks.
5.  Remove only what is genuinely obsolete after migration.

Do not remove a dependency merely because it appears unused in a quick
search. Do not remove a feature because its implementation is
inconvenient.

Express may be removed after all required endpoints and middleware
responsibilities have been migrated and verified. Wouter may be removed
after every route and navigation dependency has been replaced. Legacy
SEO injection may be removed after native metadata routes are active.

Do not perform broad dependency upgrades during this phase.

## 11. Testing and verification gates

The audit reported a baseline of 25 passing tests, a successful Next.js
build, successful type checking, and seven lint warnings. Treat those as
the supplied audit baseline, not as independently verified results.
Re-run the checks against the actual working branch before and after
implementation.

### 11.1 Automated checks

At minimum, run:

-   Unit and integration tests.
-   TypeScript checks.
-   Lint.
-   Production build.
-   Any database schema or migration consistency checks already used by
    the project.

Do not silently exclude relevant application or test code from type
checking. If separate TypeScript configurations are appropriate, explain
the separation and ensure tests are still checked.

Resolve new lint warnings and avoid introducing new warnings. Existing
warnings should be reviewed and either fixed or explicitly justified.

### 11.2 Route smoke tests

Verify every existing route, including:

-   Homepage.
-   Programme catalogue.
-   Valid programme detail.
-   Invalid programme detail returns 404.
-   Registration.
-   Authentication.
-   Invitation signup.
-   Admin access.
-   Admin invitation redemption.
-   Contact.
-   Partnership.
-   Not-found route.
-   Robots.
-   Sitemap.

Verify route-specific titles and metadata rather than a single generic
title on every page.

### 11.3 API and workflow tests

Verify:

-   tRPC requests and error handling.
-   Login and session cookie roundtrip.
-   Logout and session expiry behaviour.
-   Admin authorisation.
-   Invitation validation and one-time redemption.
-   Registration submission and existing review semantics.
-   Programme and speaker management.
-   Contact and partnership submissions.
-   Email delivery integration and template rendering.
-   Attachment and storage upload/download behaviour.
-   Notifications.
-   Cron authentication and scheduled reminders.
-   Development mock-store opt-in and production fail-closed behaviour.

Use test accounts, fixtures, and a safe test environment. Do not perform
destructive operations against production data.

### 11.4 Browser-level verification

Where a browser environment is available, test:

-   Desktop and mobile layouts.
-   Dark and light themes.
-   Header menu and theme controls.
-   Registration interaction and persistence.
-   Authentication and invitation flows.
-   Admin dashboard interactions.
-   Email composer and attachment interactions.

If browser testing is unavailable, state that clearly. Do not claim
visual verification was completed when it was not.

## 12. Recommended implementation sequence

Work incrementally. Do not attempt a large blind rewrite in one pass.

### Milestone 0 --- Baseline and migration map

-   Inspect the current branch and working tree.
-   Re-run baseline tests, type checks, lint, and production build.
-   Inventory every route, endpoint, middleware, tRPC procedure, and
    Wouter dependency.
-   Create a route/API migration matrix.
-   Record any baseline failures before making changes.

**Gate:** No implementation begins until the current baseline and
migration map are recorded.

### Milestone 1 --- Native routing and component boundaries

-   Replace Wouter route/navigation usage with Next.js navigation.
-   Refactor page entry points to Server Components by default.
-   Extract interactive sections into focused Client Components.
-   Preserve all routes, query parameters, and user-visible behaviour.
-   Implement native loading/error/not-found patterns where needed.

**Gate:** Existing routes render and core interactions remain
functional.

### Milestone 2 --- Native data and API transport

-   Establish server-only data access modules.
-   Move appropriate initial public data reads to the server.
-   Integrate tRPC through a native Next.js-compatible fetch adapter.
-   Replace Express-backed endpoints with explicit Route Handlers.
-   Preserve API contracts and authentication context.

**Gate:** All required API categories work without the Express bridge.

### Milestone 3 --- Metadata and route correctness

-   Implement route-specific Metadata API behaviour.
-   Add native robots and sitemap files.
-   Implement genuine dynamic-route 404 behaviour.
-   Verify canonical URLs, titles, descriptions, and relevant structured
    data.

**Gate:** Metadata and HTTP status codes are correct across the route
set.

### Milestone 4 --- Security and reliability corrections

-   Remove insecure hardcoded secret fallbacks.
-   Enforce production fail-closed database behaviour.
-   Add explicit development-only mock-store opt-in.
-   Strengthen server-side admin authorisation.
-   Make invitation redemption atomic where safely supported.
-   Sanitize email HTML server-side.
-   Review cron, cookies, storage, and error handling.

**Gate:** Security checks and relevant workflow tests pass.

### Milestone 5 --- Cleanup and final validation

-   Remove obsolete Wouter, Express bridge, and SEO infrastructure only
    after replacement is verified.
-   Remove only proven-dead dependencies and files.
-   Run full tests, type checks, lint, production build, route/API smoke
    tests, and available browser tests.
-   Compare the final application against the baseline and confirm no
    existing feature was lost.

**Gate:** All completion criteria below are met or remaining limitations
are explicitly documented and approved.

## 13. Phase 1 completion criteria

Phase 1 is complete only when all of the following are true:

-   [ ] Next.js App Router is the sole page-routing system.
-   [ ] Wouter is no longer used for application routing.
-   [ ] Server Components are the default for route/page composition.
-   [ ] Client Components are limited to genuine interactive/browser
    responsibilities.
-   [ ] The Express-to-Next bridge is removed.
-   [ ] Required HTTP endpoints are implemented as native Route Handlers
    or the native tRPC adapter.
-   [ ] Existing tRPC procedure contracts remain compatible.
-   [ ] Public pages use appropriate server-side data loading where
    practical.
-   [ ] Route-specific metadata is implemented.
-   [ ] Invalid programme slugs return a real 404.
-   [ ] Robots and sitemap use native Next.js support.
-   [ ] Admin authorisation is enforced server-side.
-   [ ] Invitation redemption remains accessible to intended invitees
    and is safely validated.
-   [ ] Production cannot silently fall back to mock storage or a weak
    secret.
-   [ ] Existing registration, authentication, admin, email, storage,
    notification, and cron workflows remain functional.
-   [ ] Existing design, assets, responsive behaviour, and dark/light
    themes are preserved.
-   [ ] Existing database schema and production data remain unchanged.
-   [ ] No Aurelith shared Supabase migration or identity rebrand has
    been performed.
-   [ ] Tests, type checks, lint, and production build have been run and
    their results reported.
-   [ ] Route/API smoke tests have been completed.
-   [ ] Any unavailable browser checks or unresolved risks are
    disclosed.
-   [ ] Obsolete infrastructure is removed only after its replacement
    has passed verification.

## 14. Required implementation report

At completion, produce a concise but complete report containing:

1.  **Architecture delivered:** what is now genuinely native Next.js.
2.  **Route migration:** each route and its implementation status.
3.  **API migration:** each endpoint category and its new transport.
4.  **Server/client boundaries:** major components moved or split and
    why.
5.  **Feature preservation:** confirmation of every major existing
    workflow.
6.  **Security corrections:** what changed and how it was tested.
7.  **Files changed:** grouped by area.
8.  **Files removed:** with the reason for each removal.
9.  **Dependencies changed:** packages removed or added and
    justification.
10. **Database impact:** explicitly confirm whether schema/data were
    untouched.
11. **Validation results:** exact test, typecheck, lint, build, route,
    API, and browser results.
12. **Known limitations:** anything not completed or not verifiable.
13. **Phase 2 readiness:** confirm that the architecture is ready for
    the separate identity migration without performing it.

Do not report a test as passed unless it was actually run and passed.
Distinguish completed work from proposed work and verified behaviour
from assumptions.

## 15. Change management rules

-   Work on the intended project branch and inspect the working tree
    before editing.
-   Do not overwrite or discard user changes.
-   Make changes in small, logically grouped stages.
-   Run focused tests after each major milestone.
-   Keep the application buildable throughout the migration where
    reasonably possible.
-   If an architectural decision requires a change outside Phase 1, stop
    and explain the dependency rather than silently expanding scope.
-   If a feature cannot be preserved without a product or data-model
    decision, keep the existing behaviour and raise the decision for
    approval.
-   Do not claim completion while critical workflows are untested.
-   Do not begin Phase 2, Phase 3, or Phase 4 automatically.

------------------------------------------------------------------------

## Final instruction

Implement **Phase 1 only**, following this document as the authoritative
specification.

The goal is a real native Next.js reconstruction that preserves the
current product. Do not interpret this specification as permission to
rebrand, redesign, restructure the product, migrate the shared database,
or remove existing functionality.

When Phase 1 is complete, stop and deliver the implementation report.
Wait for explicit approval before beginning Phase 2.
