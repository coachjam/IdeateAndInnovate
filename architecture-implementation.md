# IDEATE & INNOVATE

## Technical Architecture & Implementation Specification

**Document:** `architecture-implementation.md`\
**Product:** IDEATE & INNOVATE (I&I)\
**Owner:** Aurelith\
**Version:** 1.0 --- Architecture Baseline\
**Status:** Proposed technical architecture for review\
**Depends on:** Product Brief v1.0\
**Application baseline:** Next.js 15 App Router\
**Intended infrastructure:** Supabase, Cloudinary, Brevo, Paystack,
Vercel

------------------------------------------------------------------------

# 1. Purpose and Architectural Goals

This document translates the approved I&I Product Brief into an
implementable technical architecture.

It defines the system boundaries, application structure, data model,
service responsibilities, integrations, security controls, operational
workflows and implementation conventions required to build I&I as a
flexible platform for multiple cohorts.

The architecture must:

1.  Support multiple cohorts with different themes, delivery formats,
    registration forms and participant services.
2.  Keep I&I's domain model independent from the former Next Mind
    implementation.
3.  Avoid LMS features that are outside product scope.
4.  Allow administrators to configure routine operational behaviour
    without developer intervention.
5.  Keep participant-facing flows simple and mobile-first.
6.  Protect participant, attendance, certificate, partnership and
    payment data.
7.  Use reliable, retry-safe processing for certificates, email and
    payment events.
8.  Keep external providers replaceable where practical.
9.  Use environment configuration rather than hardcoded production URLs
    or secrets.
10. Be maintainable as I&I adds future cohorts and services.

## 1.1 Architecture Principles

-   **Modular monolith first:** one Next.js application with clear
    domain modules and service boundaries. Do not introduce
    microservices without a demonstrated need.
-   **Server-first:** sensitive business logic, database writes and
    provider credentials remain on the server.
-   **PostgreSQL as the source of truth:** Supabase Postgres owns
    application records and relationships.
-   **No participant accounts:** public participants interact through
    registration and secure, purpose-specific verification flows.
    Administrator authentication is separate.
-   **Configuration over hardcoding:** cohort-specific behaviour is
    stored as structured configuration and validated by the application.
-   **Provider adapters:** email, media and payment integrations are
    isolated behind server-side adapters.
-   **Explicit state transitions:** registrations, applications,
    payments, attendance and certificates use controlled status changes.
-   **Auditable operations:** sensitive administrator actions and
    important automated events are recorded.
-   **Idempotent processing:** retries must not create duplicate
    attendance, payments, certificates or communications.
-   **Progressive complexity:** implement only what the product needs;
    keep future extension points without building speculative systems.

# 2. System Context

## 2.1 High-Level Components

``` mermaid
flowchart TB
    V[Public Visitors and Participants]
    A[Administrators]
    CDN[Browser / CDN]
    APP[Next.js 15 App Router]
    DOMAIN[Domain Services]
    DB[(Supabase PostgreSQL)]
    AUTH[Supabase Auth]
    MEDIA[Cloudinary]
    EMAIL[Brevo]
    PAY[Paystack]
    JOBS[Scheduled Job Runner / Outbox]
    V --> CDN
    A --> CDN
    CDN --> APP
    APP --> DOMAIN
    DOMAIN --> DB
    APP --> AUTH
    DOMAIN --> MEDIA
    DOMAIN --> EMAIL
    DOMAIN --> PAY
    DB --> JOBS
    JOBS --> DOMAIN
```

## 2.2 Responsibilities

  -----------------------------------------------------------------------
  Component                           Responsibility
  ----------------------------------- -----------------------------------
  Next.js App Router                  Public website, admin interface,
                                      server-rendered pages, route
                                      handlers and server actions

  Domain services                     Business rules, validation, state
                                      transitions and orchestration

  Supabase Postgres                   Durable application data and
                                      relational integrity

  Supabase Auth                       Administrator authentication

  Cloudinary                          Uploaded and generated media assets

  Brevo                               Transactional and cohort
                                      communication email

  Paystack                            Initial monetary contribution
                                      checkout and payment verification

  Job runner                          Retryable background work and
                                      scheduled tasks

  Vercel                              Application hosting and scheduled
                                      invocation, subject to deployment
                                      configuration
  -----------------------------------------------------------------------

## 2.3 Architectural Style

Use a **modular monolith**.

All product modules live in one deployable Next.js application, but each
module owns its business logic, validation and data-access functions.
Modules may share infrastructure utilities but should not reach into one
another's internal implementation casually.

This approach fits the current project size and avoids the operational
overhead of microservices, distributed transactions and multiple
deployments.

# 3. Application Architecture

## 3.1 Next.js Application Layers

The application should be separated into these logical layers:

1.  **Presentation layer:** React Server Components, client components,
    layouts and forms.
2.  **Application layer:** use cases such as create registration, open
    attendance, issue certificate or approve partnership.
3.  **Domain layer:** entities, policies, state transitions and business
    rules.
4.  **Infrastructure layer:** Supabase repositories, Cloudinary, Brevo,
    Paystack, job runner and logging.

UI components must not contain payment verification, certificate
eligibility or other critical business rules.

## 3.2 Suggested Project Structure

``` text
app/
  (public)/
    page.tsx
    about/
    cohorts/
      page.tsx
      [slug]/
    gallery/
    partner-with-us/
    community/
    aurelith/
    contact/
    faqs/
    get-dp/
    get-certificate/
    verify-certificate/
    legal/
      privacy/
      terms/

  (admin)/
    admin/
      layout.tsx
      page.tsx
      cohorts/
      registrations/
      attendance/
      dp-studio/
      certificates/
      partnerships/
      people/
      gallery/
      communications/
      content/
      settings/
      audit/

  api/
    webhooks/
      paystack/
    jobs/
      process-outbox/
    media/
      cloudinary-signature/
    public/
      attendance/
      certificates/

src/
  modules/
    cohorts/
    registrations/
    attendance/
    display-pictures/
    certificates/
    partnerships/
    people/
    gallery/
    communications/
    content/
    administration/
    audit/
  shared/
    auth/
    config/
    db/
    email/
    media/
    payments/
    jobs/
    validation/
    errors/
    logging/
  components/
  lib/
  types/
supabase/
  migrations/
  seed/
  tests/
```

The exact route names may change during implementation, but the
separation between public experiences, administration, API endpoints and
domain modules should remain.

## 3.3 Server and Client Boundaries

Use Server Components by default.

Use Client Components only where interaction requires browser state,
such as:

-   Multi-step forms.
-   Search and selection interfaces.
-   Image crop and preview.
-   Theme controls.
-   Interactive gallery filters.
-   Admin data tables with client-side controls.

All privileged database writes and provider calls must occur in
server-side services or route handlers.

Never expose the Supabase service-role key, Paystack secret key, Brevo
API key or Cloudinary API secret to the browser.

## 3.4 Route and API Conventions

-   Public pages use readable, stable slugs.
-   Internal database IDs are not used as public security credentials.
-   Route handlers validate all incoming parameters and request bodies.
-   Server actions call the same application services as route handlers;
    business rules must not be duplicated.
-   API responses use consistent success and error shapes.
-   Sensitive endpoints apply rate limiting and request-size limits.
-   Webhook endpoints verify provider authenticity before processing
    events.

# 4. Domain Model

The new I&I schema must be designed independently. Existing Next Mind
tables may be inspected for migration knowledge, but they must not be
reused as the product's domain model merely by renaming them.

## 4.1 Core Domains

  -----------------------------------------------------------------------
  Domain                              Main responsibility
  ----------------------------------- -----------------------------------
  Cohorts                             Editions, publication,
                                      configuration and lifecycle

  Registration                        Participant records, cohort
                                      registrations and custom form
                                      answers

  Attendance                          Attendance sessions, verification
                                      challenges and attendance records

  Display Pictures                    DP templates, generation requests
                                      and generated assets

  Certificates                        Templates, eligibility snapshots,
                                      issuance, retrieval and
                                      verification

  Partnerships                        Applications, contribution
                                      proposals, payment records and
                                      public partner profiles

  People                              Person and organisation profiles
                                      and cohort roles

  Gallery                             Media assets, cohort associations
                                      and central-gallery selection

  Communications                      Templates, audiences, delivery
                                      attempts and provider events

  Content                             Public pages, FAQs, announcements
                                      and site settings

  Administration                      Admin profiles, roles and
                                      permissions

  Audit                               Administrative and system event
                                      history

  Jobs                                Durable outbox and retryable
                                      asynchronous tasks
  -----------------------------------------------------------------------

## 4.2 Entity Relationship Overview

``` mermaid
erDiagram
    COHORTS ||--o{ REGISTRATIONS : receives
    PARTICIPANTS ||--o{ REGISTRATIONS : makes
    COHORTS ||--o{ ATTENDANCE_SESSIONS : has
    REGISTRATIONS ||--o{ ATTENDANCE_RECORDS : earns
    ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_RECORDS : records
    COHORTS ||--o{ DP_TEMPLATES : configures
    COHORTS ||--o{ CERTIFICATE_TEMPLATES : configures
    REGISTRATIONS ||--o{ CERTIFICATES : may_receive
    COHORTS ||--o{ PARTNERSHIP_APPLICATIONS : receives
    ORGANISATIONS ||--o{ PARTNERSHIP_APPLICATIONS : submits
    COHORTS ||--o{ COHORT_MEDIA : contains
    MEDIA_ASSETS ||--o{ COHORT_MEDIA : referenced_by
    COHORTS ||--o{ COHORT_PEOPLE : features
    PEOPLE ||--o{ COHORT_PEOPLE : assigned
    ORGANISATIONS ||--o{ COHORT_PEOPLE : assigned
```

The diagram is conceptual. Exact foreign keys, optional relationships
and join-table details are specified below.

# 5. Database Architecture

## 5.1 Database Conventions

Use Supabase PostgreSQL.

Recommended conventions:

-   UUID primary keys for internal records.
-   `created_at` and `updated_at` timestamps on mutable entities.
-   `created_by` and `updated_by` where administrative accountability
    matters.
-   UTC timestamps in storage; render in the configured cohort timezone.
-   Foreign keys with deliberate delete behaviour.
-   Unique constraints for business invariants.
-   Check constraints for simple database-level rules.
-   JSONB only for genuinely variable configuration or form-answer
    payloads, not as a replacement for relational modelling.
-   Index foreign keys and common filter/search columns.
-   Use migrations as the source of truth for schema changes.

## 5.2 Cohorts

### `cohorts`

Suggested fields:

  Field                    Type          Notes
  ------------------------ ------------- ----------------------------------------------
  id                       uuid          Primary key
  slug                     text          Unique public identifier
  title                    text          Cohort display name
  edition_label            text          Optional edition label
  theme                    text          Optional theme
  summary                  text          Short description
  description              text          Long description
  objectives               jsonb         Structured objectives
  audience                 jsonb         Intended audience
  eligibility              jsonb         Eligibility information
  delivery_mode            text          Configurable supported value
  timezone                 text          IANA timezone identifier
  status                   enum/text     draft, upcoming, active, completed, archived
  starts_at                timestamptz   Nullable
  ends_at                  timestamptz   Nullable
  registration_opens_at    timestamptz   Nullable
  registration_closes_at   timestamptz   Nullable
  published_at             timestamptz   Nullable
  created_by               uuid          Admin reference
  created_at               timestamptz   
  updated_at               timestamptz   

Do not assume all cohorts have identical dates or delivery structures.

### `cohort_configurations`

Keep high-level cohort settings separate from the descriptive record.

Suggested fields:

-   `cohort_id` --- unique foreign key.
-   `registration_mode` --- automatic or manual.
-   `attendance_enabled`.
-   `attendance_policy` --- structured validated JSON.
-   `certificate_issuance_mode` --- automatic or manual.
-   `certificate_release_at` --- nullable.
-   `certificate_policy` --- structured validated JSON.
-   `dp_enabled`.
-   `gallery_enabled`.
-   `partnership_enabled`.
-   `page_sections` --- ordered, validated section configuration.
-   `participant_services` --- validated service visibility and release
    configuration.
-   `created_at`, `updated_at`.

Use application-level schemas to validate JSON configuration before
saving or consuming it. Do not let arbitrary JSON silently control
server behaviour.

### Cohort content tables

Use relational tables for content that needs independent editing,
ordering or publication:

-   `cohort_announcements`
-   `cohort_faqs`
-   `cohort_page_sections` where a section requires structured content
-   `cohort_service_settings` if service configuration becomes too
    complex for the configuration record

Avoid storing the entire cohort page as one large unvalidated JSON
document.

## 5.3 Participants and Registrations

### `participants`

Represents a person known to the I&I platform. This is not an account
and does not grant login access.

Suggested fields:

-   `id`
-   `full_name`
-   `normalized_name`
-   `email`
-   `normalized_email`
-   `phone`
-   `location`
-   `created_at`
-   `updated_at`

The platform should avoid collecting unnecessary profile information.

Email should be normalized for duplicate detection. Decide during
implementation whether a participant may use different email addresses
across cohorts; do not assume that email alone is a universal person
identifier.

### `registrations`

Represents a participant's registration for one cohort.

Suggested fields:

-   `id`
-   `cohort_id`
-   `participant_id`
-   `registration_reference`
-   `status` --- pending, accepted, rejected, withdrawn, waitlisted if
    enabled
-   `submitted_at`
-   `reviewed_at`
-   `reviewed_by`
-   `source`
-   `consent_version`
-   `created_at`
-   `updated_at`

Constraints:

-   Prevent duplicate active registrations for the same participant and
    cohort according to the approved duplicate policy.
-   Use a unique registration reference.
-   Preserve the registration record for audit and certificate linkage.
-   Do not delete a registration simply because a participant withdraws.

### Configurable registration forms

Use:

-   `registration_form_versions`
-   `registration_form_fields`
-   `registration_answers`

A form version belongs to a cohort and has a publication state. Each
field has a stable key, label, input type, required flag, validation
configuration and display order.

Answers should reference the form version and field key. Use typed
columns for common searchable values where appropriate; JSONB may hold
structured answers for less common cohort-specific fields.

Published form versions should be immutable. If an administrator changes
the form, create a new version so historical submissions remain
interpretable.

## 5.4 Attendance

### `attendance_sessions`

Suggested fields:

-   `id`
-   `cohort_id`
-   `name`
-   `session_date`
-   `opens_at`
-   `closes_at`
-   `late_cutoff_at` --- nullable
-   `status` --- scheduled, open, closed, cancelled
-   `created_at`
-   `updated_at`

All timestamps should be stored in UTC after interpreting the cohort's
configured timezone.

### `attendance_records`

Suggested fields:

-   `id`
-   `cohort_id`
-   `session_id`
-   `registration_id`
-   `marked_at`
-   `attendance_status` --- present, late, excused if policy supports it
-   `verification_method`
-   `created_at`

Database invariant:

`UNIQUE(session_id, registration_id)`

This prevents duplicate attendance for one registration in one session.

### Attendance search and identity verification

A name-only attendance search is not sufficient proof of identity. The
recommended design preserves the requested search experience while
adding a lightweight verification step:

1.  Participant searches their registered name.
2.  The system returns minimally identifying matches, not full
    participant records.
3.  Participant selects the correct record.
4.  The system sends a short-lived one-time code to the email address
    already attached to that registration.
5.  Participant enters the code.
6.  The server verifies the code, session window and registration
    status.
7.  The server creates the attendance record transactionally.

The public search endpoint must not reveal full email addresses, phone
numbers or registration details.

Implement verification challenges in
`attendance_verification_challenges` with:

-   Hashed code or token, never plaintext.
-   Registration and session references.
-   Expiration timestamp.
-   Attempt counter.
-   Used timestamp.
-   Rate-limit metadata.

Codes must be short-lived, single-use and rate-limited. Do not log the
code.

**Decision requiring owner confirmation:** email one-time verification
is the proposed safeguard. If the operational context requires a
different method, settle it before implementation.

### Attendance calculation

Calculate the percentage from applicable, non-cancelled sessions and the
registration's attendance records:

`attendance_rate = attended_applicable_sessions / total_applicable_sessions * 100`

Use decimal arithmetic and define rounding only for display. Eligibility
uses the unrounded value and the current rule is strictly `> 60`.

The policy must define how late and excused attendance count. Cancelled
sessions should not inflate the denominator.

Store the eligibility calculation result and policy version as a
snapshot when certificate eligibility is evaluated, so later policy
edits do not silently rewrite historical decisions.

## 5.5 Display Picture Generation

Tables:

-   `dp_templates`
-   `dp_generation_requests`
-   `generated_assets`

`dp_templates` should reference a cohort and store the Cloudinary asset
identifier, template dimensions, field placement configuration, version,
publication state and creator.

Placement configuration should use normalized coordinates or another
documented coordinate system, not device-specific pixel positions alone.

`dp_generation_requests` records requested name, source portrait asset,
template version, status, generated asset reference, error details and
timestamps.

The server must validate uploaded portrait files and enforce configured
limits. Generated output should be stored as a Cloudinary asset and
associated with the request.

A participant should not be able to overwrite another participant's
generated asset or retrieve private upload identifiers belonging to
someone else.

**Open product decision:** whether DP generation is restricted to
registered participants. Implement a configurable access policy only
after this is decided.

## 5.6 Certificates

### `certificate_templates`

Suggested fields:

-   `id`
-   `cohort_id`
-   `asset_public_id`
-   `template_version`
-   `render_configuration`
-   `status`
-   `created_by`
-   timestamps

Published template versions should be immutable. Updating a design
creates a new version.

### `certificates`

Suggested fields:

-   `id`
-   `cohort_id`
-   `registration_id`
-   `certificate_template_id`
-   `certificate_id` --- unique, non-sequential public identifier
-   `holder_name_snapshot`
-   `attendance_rate_snapshot`
-   `eligibility_policy_snapshot`
-   `status` --- issued, revoked, superseded
-   `issued_at`
-   `revoked_at`
-   `revocation_reason`
-   `asset_public_id`
-   timestamps

Constraints:

-   Unique `certificate_id`.
-   Unique active certificate per registration and cohort, unless a
    formally approved reissue workflow supersedes it.
-   Certificate records must remain auditable after revocation.

### `certificate_issuance_jobs`

Tracks generation and issuance:

-   `id`
-   `cohort_id`
-   `registration_id`
-   `certificate_id` --- nullable until allocated
-   `status` --- queued, processing, completed, failed
-   `attempt_count`
-   `last_error`
-   `idempotency_key`
-   timestamps

Use a unique idempotency key based on cohort, registration and issuance
generation/version.

### Eligibility and issuance workflow

1.  Cohort reaches the configured issuance trigger.
2.  The eligibility service loads the current approved policy.
3.  It evaluates registration status and applicable attendance.
4.  It records an eligibility snapshot and decision.
5.  In automatic mode, eligible records are queued for issuance.
6.  In manual mode, the dashboard presents eligible candidates for
    administrator review and action.
7.  A job allocates a unique certificate ID and renders the selected
    immutable template version.
8.  The generated file is stored and the certificate record is
    committed.
9.  A communication job sends retrieval instructions through Brevo.
10. Failures are retryable and visible to administrators.

Use a transaction for record allocation and state changes. Rendering and
provider calls should occur outside long-running database transactions.

### Certificate retrieval

Require full name and full certificate ID. Normalize the name
consistently and compare it with the stored holder-name snapshot. Apply
rate limiting and return generic errors that do not reveal whether a
certificate ID exists.

After successful validation, issue a short-lived download URL or stream
the file through an authorized server endpoint. Do not expose private
Cloudinary credentials.

### Certificate verification

Support:

-   Full certificate ID.
-   Cohort plus suffix lookup, if the suffix is sufficiently long and
    resolves to exactly one record.

A suffix lookup must return no result if it matches zero or multiple
records. Do not return a list of possible holders.

Only show approved public fields. Rate-limit requests, monitor repeated
failures and avoid exposing internal UUIDs, email addresses or private
records.

## 5.7 Partnerships and Payments

### `organisations`

Represents an organisation profile independently of any single
application.

Suggested fields:

-   `id`
-   `official_name`
-   `normalized_name`
-   `logo_asset_id`
-   `website_url`
-   `official_social_links`
-   `approved_description`
-   `profile_status`
-   timestamps

### `partnership_applications`

Suggested fields:

-   `id`
-   `organisation_id`
-   `cohort_id` --- nullable only if platform-wide applications are
    approved
-   `partnership_type` --- partner, sponsor, affiliate
-   `contribution_type` --- free, monetary, in_kind
-   `contact_name`
-   `contact_email`
-   `contact_phone`
-   `organisation_description`
-   `proposal`
-   `application_status`
-   `submitted_at`
-   `reviewed_by`
-   `reviewed_at`
-   timestamps

Do not make payment status the same field as application status.

### `partnership_contributions`

Stores the applicant's proposal:

-   `id`
-   `application_id`
-   `contribution_type`
-   `proposed_amount`
-   `currency`
-   `minimum_at_submission`
-   `in_kind_description`
-   `assessment_status`
-   `assessment_notes`
-   timestamps

Snapshot the minimum contribution at submission so later configuration
changes do not alter the original application terms.

### `partnership_payments`

Suggested fields:

-   `id`
-   `application_id`
-   `provider`
-   `provider_reference`
-   `amount`
-   `currency`
-   `payment_status`
-   `initialization_payload_reference`
-   `verified_at`
-   `provider_event_reference`
-   timestamps

Never store card details or sensitive payment credentials.

### Payment workflow

1.  Server validates the application and contribution amount.
2.  Server creates a pending payment record with a unique reference.
3.  Server initializes Paystack using secret credentials.
4.  Browser is redirected to the provider checkout.
5.  Browser return URL displays a pending/processing state; it does not
    declare payment successful.
6.  Paystack webhook is authenticated and processed idempotently.
7.  Server verifies the transaction with Paystack where required.
8.  Payment record is updated to confirmed only after authoritative
    verification.
9.  Application workflow is updated according to the approved policy.
10. The committee invitation is queued for the monetary-contribution
    pathway after confirmed payment.

The payment event must not automatically publish or approve a public
partnership profile.

### Provider adapter

Define a payment interface, for example:

-   `initializePayment()`
-   `verifyPayment()`
-   `verifyWebhook()`
-   `normalizeProviderEvent()`

Implement Paystack first. Flutterwave can later implement the same
interface without changing partnership domain logic.

### Partnership invitations

Store invitation links in cohort-level configuration or a dedicated
`cohort_invitation_settings` table. Do not place private invitation
links in public cohort data.

Record invitation delivery in communications logs.

**Open decisions:** refund policy, platform-wide applications,
future/unpublished cohort applications and
organisation-to-multiple-cohort rules must be settled before final
workflow implementation.

## 5.8 People and Cohort Roles

Use separate profile entities for individuals and organisations.

Suggested tables:

-   `people`
-   `organisations`
-   `cohort_people`
-   `cohort_organisations` only if a separate organisation assignment
    model is needed; otherwise a shared polymorphic assignment model may
    be considered.

A simple and strongly typed initial design is:

`cohort_people`: - `id` - `cohort_id` - `person_id` - `category` -
`role_title` - `display_order` - `published`

`cohort_organisations`: - `id` - `cohort_id` - `organisation_id` -
`category` - `role_title` - `display_order` - `published`

This avoids ambiguous polymorphic foreign keys.

An organisation may be both a sponsor and a partner in a cohort only if
the product rules permit multiple category assignments. If so, represent
assignments as separate rows or a role-assignment table rather than
duplicating the organisation profile.

## 5.9 Gallery and Media

Suggested tables:

-   `media_assets`
-   `cohort_media`
-   `central_gallery_items`

`media_assets` stores provider, provider asset ID, resource type,
format, dimensions, file size, alt text, upload owner,
moderation/publication state and timestamps.

`cohort_media` links an asset to a cohort and stores caption,
description, display order and publication state.

`central_gallery_items` references a cohort-media record or media asset
and stores central-gallery ordering and publication metadata.

Do not duplicate a Cloudinary file merely to show it in the central
gallery.

Use Cloudinary signed uploads or a server-generated upload signature.
The browser must never receive the Cloudinary API secret.

Validate upload intent, allowed formats, size, ownership and upload
destination on the server. Treat uploaded media as unpublished until an
authorized administrator publishes it.

## 5.10 Communications

Suggested tables:

-   `communication_templates`
-   `communication_campaigns`
-   `communication_deliveries`
-   `provider_webhook_events`

A delivery record should capture:

-   Recipient reference and destination.
-   Template/version.
-   Related cohort or domain record.
-   Provider.
-   Provider message ID.
-   Delivery state.
-   Attempt count.
-   Last error.
-   Sent and delivered timestamps where available.

Avoid duplicating unnecessary personal information into communication
logs. Restrict access to message destinations and delivery details.

Brevo is the first email adapter. WhatsApp integration is not assumed to
be direct API integration until that decision is made.

## 5.11 Administration and Audit

Suggested tables:

-   `admin_profiles`
-   `admin_roles`
-   `admin_permissions`
-   `admin_role_permissions`
-   `admin_user_roles`
-   `audit_logs`

Supabase Auth user IDs identify administrator accounts. Do not create
participant accounts.

Audit events should include actor, action, entity type, entity ID,
timestamp, request/correlation ID and a safe summary of changed fields.

Do not log secrets, verification codes, full payment credentials or
unnecessary participant data.

## 5.12 Jobs and Outbox

Suggested tables:

-   `outbox_events`
-   `background_jobs`
-   `job_attempts`

Use an outbox pattern: the application commits a domain change and an
outbox event in the same database transaction. A worker later processes
the event and invokes the relevant provider or service.

Examples:

-   Registration accepted → send confirmation email.
-   Payment confirmed → issue committee invitation.
-   Certificate issued → send retrieval email.
-   Gallery asset approved → update publication metadata.

Workers must claim jobs safely, use idempotency keys, apply bounded
retries with backoff and move repeatedly failing work to a
dead-letter/failed state for administrator review.

# 6. Authentication, Authorization and Row-Level Security

## 6.1 Administrator Authentication

Use Supabase Auth for administrator authentication.

The admin area must require an authenticated administrator profile and
active role assignment.

No public participant account system is required.

Admin onboarding should be invitation-based or controlled by a Super
Administrator. Public self-registration must not create administrator
access.

## 6.2 Role-Based Access Control

Use permissions rather than scattered role-name checks.

Example permission keys:

-   `cohorts.read`, `cohorts.create`, `cohorts.update`,
    `cohorts.publish`
-   `registrations.read`, `registrations.export`, `registrations.review`
-   `attendance.read`, `attendance.manage`, `attendance.override`
-   `certificates.read`, `certificates.issue`, `certificates.revoke`
-   `partnerships.read`, `partnerships.review`, `partnerships.publish`,
    `partnerships.refund`
-   `gallery.manage`
-   `people.manage`
-   `communications.send`
-   `settings.manage`
-   `admins.manage`
-   `audit.read`

The final role-permission matrix must be approved before admin
implementation.

## 6.3 Supabase RLS Strategy

Enable Row Level Security on tables exposed through Supabase APIs.

Recommended approach:

-   Public browser access should be limited to explicitly public,
    published data.
-   Sensitive tables should not be directly readable by anonymous
    clients.
-   Privileged server operations use server-side Supabase clients and
    enforce application authorization.
-   The service-role key is server-only and bypasses RLS; every use must
    be narrowly scoped and preceded by authorization and validation.
-   Admin data access should be checked on the server for every
    protected operation.
-   Do not rely on hidden UI controls as authorization.

Where possible, use dedicated database functions or narrowly scoped
repositories for sensitive transactional operations.

## 6.4 Public Data Views

Expose only fields required by public pages.

Examples:

-   Published cohort summaries.
-   Published cohort page content.
-   Published people and organisation profiles.
-   Public gallery items.
-   Public certificate verification result fields.

Do not expose raw participant, registration, payment, application or
audit tables to anonymous access.

# 7. External Integrations

## 7.1 Supabase

Use Supabase for:

-   PostgreSQL database.
-   Administrator authentication.
-   Database migrations.
-   RLS.
-   Optional database functions for transactional invariants.

Keep database access behind repository functions in the application.

Use separate development, preview/staging and production environments
where available. Never point local development or automated tests at
production data by default.

## 7.2 Cloudinary

Use Cloudinary for:

-   Cohort gallery images and videos.
-   Organisation logos.
-   Person portraits.
-   DP source portraits and generated DPs.
-   Certificate template artwork and generated certificate files,
    subject to privacy configuration.

Store provider identifiers and metadata in Postgres.

Use signed upload flows for protected uploads. Define folders or
structured public IDs by asset type and environment. Avoid placing
participant email addresses or other personal information in public
asset IDs.

## 7.3 Brevo

Use Brevo for transactional email.

Email templates should be versioned or managed with a stable template
identifier and validated merge data.

Recommended communication events include:

-   Registration received.
-   Registration accepted or declined.
-   Cohort update.
-   Attendance verification code.
-   Certificate issued.
-   Partnership application received.
-   Payment confirmed.
-   Committee invitation.
-   Partnership decision.

Record provider response IDs and delivery status. A provider acceptance
response is not the same as confirmed delivery.

## 7.4 Paystack

Use Paystack for initial monetary contribution processing.

Requirements:

-   Initialize transactions server-side.
-   Use unique references.
-   Verify webhook signatures according to current Paystack
    documentation.
-   Verify transaction status and amount server-side.
-   Match currency and expected amount.
-   Process each provider event idempotently.
-   Do not trust browser redirects as payment proof.
-   Do not store card details.

The exact webhook signature algorithm and headers must be implemented
from the current official Paystack documentation during integration, not
guessed from memory.

## 7.5 WhatsApp

WhatsApp is a communication channel in the product, but direct
provider/API integration is not yet confirmed.

For the first release, the platform may display configured official
contact details and support administrator-managed communication.

If a WhatsApp Business API integration is later approved, isolate it
behind a communication adapter and document template approval, opt-in,
delivery and cost requirements.

# 8. Dynamic Configuration and Environment

## 8.1 Environment Variables

Use validated environment configuration.

Proposed variables:

``` text
# Application
NODE_ENV
PUBLIC_APP_URL
NEXT_PUBLIC_APP_URL

# Supabase
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY

# Cloudinary
CLOUDINARY_CLOUD_NAME
CLOUDINARY_API_KEY
CLOUDINARY_API_SECRET

# Brevo
BREVO_API_KEY
BREVO_SENDER_EMAIL
BREVO_SENDER_NAME

# Paystack
PAYSTACK_SECRET_KEY
PAYSTACK_PUBLIC_KEY
PAYSTACK_WEBHOOK_SECRET

# Job processing
JOB_RUNNER_SECRET
```

Only variables intentionally required by browser code should use the
`NEXT_PUBLIC_` prefix. Do not expose secret keys through public
environment variables.

The final variable names must be reconciled with the existing repository
and deployment configuration before implementation. Avoid maintaining
duplicate URL variables with inconsistent values.

## 8.2 URL Construction

Create one server-side configuration module that validates and exports
the canonical application URL.

All generated links must derive from this configuration:

-   Email links.
-   Certificate retrieval links.
-   Verification links.
-   Payment callback and return URLs.
-   Invitation and public service links.

Do not scatter literal production domains through components or
services.

External Aurelith and Aurelian Community URLs should be managed as
verified settings or environment configuration.

## 8.3 Timezone Handling

-   Store timestamps in UTC.
-   Store an IANA timezone identifier per cohort.
-   Interpret administrator-entered local dates/times using that cohort
    timezone.
-   Display times in the relevant cohort timezone and make the timezone
    clear in admin interfaces.
-   Test daylight-saving transitions even if the initial cohort timezone
    is Africa/Lagos.

# 9. Core Workflows and State Machines

## 9.1 Registration

``` mermaid
flowchart TD
    A[Visitor opens cohort] --> B[Loads published registration form]
    B --> C[Submits form]
    C --> D[Validate fields and duplicate policy]
    D --> E{Registration mode}
    E -->|Automatic| F[Accept registration]
    E -->|Manual| G[Create pending registration]
    F --> H[Write registration and outbox event]
    G --> H
    H --> I[Queue Brevo acknowledgement]
    I --> J[Show submission result]
```

Registration write and outbox event should be committed atomically.

## 9.2 Attendance

``` mermaid
flowchart TD
    A[Participant opens Attendance] --> B[Check current session]
    B --> C{Session open?}
    C -->|No| D[Show closed-sheet message and support contacts]
    C -->|Yes| E[Search registered name]
    E --> F[Select minimal matching record]
    F --> G[Send verification code]
    G --> H[Verify code and session window]
    H --> I{Valid?}
    I -->|No| J[Show safe error and rate limit]
    I -->|Yes| K[Insert attendance transactionally]
    K --> L[Unique constraint prevents duplicate]
    L --> M[Show thank-you confirmation]
```

Session availability must be checked on the server at submission time,
not only when the page loads.

## 9.3 Certificate Issuance

``` mermaid
flowchart TD
    A[Cohort reaches issuance trigger] --> B[Evaluate eligibility]
    B --> C{Eligible?}
    C -->|No| D[Record ineligible result]
    C -->|Yes| E{Issuance mode}
    E -->|Automatic| F[Queue issuance job]
    E -->|Manual| G[Await admin action]
    G --> H[Admin approves issuance]
    H --> F
    F --> I[Allocate unique certificate ID]
    I --> J[Render immutable template version]
    J --> K[Store file and certificate record]
    K --> L[Queue Brevo retrieval email]
```

## 9.4 Partnership Payment

``` mermaid
flowchart TD
    A[Applicant submits monetary proposal] --> B[Validate minimum and currency]
    B --> C[Create pending payment]
    C --> D[Initialize Paystack server-side]
    D --> E[Applicant completes provider checkout]
    E --> F[Return page shows processing]
    E --> G[Paystack webhook]
    G --> H[Verify signature and transaction]
    H --> I{Amount and status valid?}
    I -->|No| J[Record failure or mismatch]
    I -->|Yes| K[Mark payment confirmed idempotently]
    K --> L[Queue committee invitation]
    L --> M[Partnership remains subject to its separate approval/publication state]
```

## 9.5 Job Processing

A durable outbox event is created in the same transaction as the domain
change. A scheduled worker claims pending work, processes it and records
success or retryable failure.

The worker must tolerate duplicate invocation and concurrent execution.

# 10. Background Processing and Reliability

## 10.1 Initial Job Architecture

Start with a database-backed outbox and job table. This is sufficient
for the first release and avoids introducing an external queue before
scale requires it.

A scheduled Vercel Cron invocation or secured worker endpoint can
trigger processing. The endpoint must authenticate the caller with a
server-only secret and process a bounded batch.

If workload or concurrency later exceeds this approach, evaluate a
dedicated queue without changing domain event contracts.

## 10.2 Job Requirements

Every job should have:

-   Unique ID.
-   Type.
-   Payload schema version.
-   Idempotency key.
-   Status.
-   Attempt count.
-   Next attempt time.
-   Lease/claim information.
-   Last error summary.
-   Created and completed timestamps.

Use exponential backoff with a maximum attempt count. Permanent failures
should be visible in the admin dashboard.

## 10.3 Idempotency

Examples:

-   One attendance record per session and registration.
-   One active certificate issuance per registration and cohort/template
    generation.
-   One payment confirmation per provider transaction reference.
-   One processing result per provider webhook event.
-   One communication delivery per intended event/template/recipient
    combination where duplicates are not desired.

Do not rely solely on application-level "check then insert" logic. Use
database constraints for invariants.

# 11. Security and Privacy Architecture

## 11.1 General Controls

-   Validate all input on the server using shared schemas.
-   Enforce authorization in server services.
-   Keep provider secrets server-side.
-   Apply rate limits to public search, attendance verification,
    certificate retrieval and verification endpoints.
-   Use CSRF-safe patterns for state-changing browser requests.
-   Restrict upload size, type and destination.
-   Escape user-generated content when rendering.
-   Use secure, HTTP-only cookies for administrator sessions as
    supported by the auth integration.
-   Set security headers and a considered Content Security Policy.
-   Avoid logging full request bodies containing personal information.
-   Use correlation IDs for support and debugging.

## 11.2 Data Protection

-   Collect only necessary participant information.
-   Restrict access to participant contact information.
-   Define retention periods for unsuccessful applications, participant
    records, verification challenges and uploaded portraits.
-   Support controlled correction and deletion requests where legally
    and operationally appropriate.
-   Keep audit records for sensitive administrative actions.
-   Do not expose payment data or internal identifiers publicly.

The final retention schedule and privacy wording require owner approval
and should be checked against applicable Nigerian data-protection
requirements before production.

## 11.3 Attendance Abuse Prevention

-   Search results expose minimal information.
-   Verification code is sent only to the registered email.
-   Codes expire and are single-use.
-   Attempts and resends are rate-limited.
-   Attendance is recorded only if the session is open at final
    submission.
-   Unique database constraint blocks duplicate marks.
-   Administrative overrides require permission and an audit reason.

## 11.4 Certificate Abuse Prevention

-   Use high-entropy, non-sequential IDs.
-   Rate-limit retrieval and verification.
-   Return generic failure messages.
-   Do not expose record-existence details through timing or response
    differences where practical.
-   Keep revoked records and status history.
-   Use short-lived file access URLs or authorized streaming.

## 11.5 Payment Security

-   Verify webhook authenticity.
-   Verify transaction status, amount, currency and reference.
-   Make webhook processing idempotent.
-   Never trust client-provided payment success.
-   Never store card numbers, CVV or provider authentication secrets.

# 12. Search, Filtering and Data Access

Use indexed relational queries for admin search and filtering.

Recommended indexes include:

-   `cohorts.slug` unique.
-   `cohorts.status`, `cohorts.published_at`.
-   `registrations.cohort_id`, `registrations.status`,
    `registrations.participant_id`.
-   Normalized participant name and email where search is needed.
-   `attendance_sessions.cohort_id`, `opens_at`, `closes_at`, `status`.
-   `attendance_records.session_id`, `registration_id`.
-   `certificates.certificate_id` unique.
-   `partnership_applications.cohort_id`, `application_status`,
    `partnership_type`.
-   `partnership_payments.provider_reference` unique.
-   `media_assets.provider_asset_id`.
-   Job status and `next_attempt_at`.

For participant attendance search, use a narrowly scoped server
endpoint. Do not expose a generic participant directory.

For admin lists, use server-side pagination and filtering. Avoid loading
entire registration or certificate datasets into the browser.

# 13. Observability and Auditability

## 13.1 Application Logging

Use structured logs with:

-   Timestamp.
-   Severity.
-   Environment.
-   Request/correlation ID.
-   Module.
-   Action.
-   Safe entity reference.
-   Error code.

Never include secrets, verification codes, full payment credentials or
unnecessary personal data.

## 13.2 Monitoring

Monitor:

-   Application errors.
-   Database connection and query failures.
-   Webhook failures.
-   Payment verification mismatches.
-   Job queue age and failure count.
-   Certificate generation failures.
-   Email delivery failures.
-   Upload failures.
-   Rate-limit activity.

## 13.3 Audit Events

Record at least:

-   Admin sign-in/security events where available.
-   Cohort publication and configuration changes.
-   Registration decisions.
-   Attendance overrides.
-   Certificate issuance, correction and revocation.
-   Partnership review and publication decisions.
-   Payment-related administrative actions.
-   Role and permission changes.
-   Settings changes.

Audit records should be append-only for normal administrators. Any
exceptional correction process must itself be audited.

# 14. Testing Architecture

## 14.1 Unit Tests

Test domain policies and pure functions:

-   Registration approval policy.
-   Duplicate registration rules.
-   Attendance window evaluation.
-   Attendance percentage and `>60%` eligibility.
-   Certificate eligibility.
-   Certificate ID validation.
-   Partnership state transitions.
-   Contribution minimum validation.
-   Payment event normalization.
-   Role-permission checks.

## 14.2 Integration Tests

Test:

-   Supabase repositories and constraints.
-   Registration transaction plus outbox event.
-   Attendance verification and duplicate prevention.
-   Certificate issuance idempotency.
-   Paystack webhook signature and transaction verification.
-   Brevo delivery adapter behaviour.
-   Cloudinary upload signature generation.
-   RBAC and RLS boundaries.

Use provider test modes and mocked adapters where appropriate.

## 14.3 End-to-End Tests

Critical paths:

1.  Visitor discovers a cohort and registers.
2.  Automatic and manual registration modes.
3.  Attendance closed and attendance open flows.
4.  Duplicate attendance rejection.
5.  Attendance eligibility threshold boundary tests: 60%, just above
    60%, and below 60%.
6.  DP generation.
7.  Automatic and manual certificate issuance.
8.  Certificate retrieval and verification.
9.  Certificate revocation.
10. Free, monetary and in-kind partnership application paths.
11. Payment success, failure, duplicate webhook and mismatched amount.
12. Admin permission restrictions.
13. Mobile responsive flows and both colour themes.

## 14.4 Boundary and Failure Tests

Test:

-   Session opening and closing boundaries.
-   Cohort timezone conversion.
-   Expired and reused verification codes.
-   Multiple matching certificate suffixes.
-   Concurrent issuance attempts.
-   Duplicate provider webhooks.
-   Cloudinary or Brevo downtime.
-   Job retries and dead-letter handling.
-   Admin permission removal during an active session.

# 15. Deployment and Environments

Maintain separate environments:

-   Local development.
-   Preview or staging.
-   Production.

Each environment should have its own Supabase project or isolated
database, provider credentials and storage configuration wherever
feasible.

Deployment checklist:

1.  Apply reviewed database migrations.
2.  Validate environment variables.
3.  Confirm canonical public URL.
4.  Confirm provider webhook URLs.
5.  Confirm scheduled job authentication.
6.  Verify Supabase RLS policies.
7.  Confirm Cloudinary upload restrictions.
8.  Confirm Brevo sender identity and templates.
9.  Confirm Paystack live/test mode and webhook configuration.
10. Run smoke tests for registration, attendance, certificates and
    partnerships.
11. Verify backups and rollback procedure.

Never run destructive schema or data migrations against production
without a reviewed backup and rollback plan.

# 16. Migration and Existing Codebase Strategy

Phase 1 reconstructed the application into a native Next.js App Router
architecture. Phase 2 migrated identity and brand references.

The next implementation should preserve useful work already completed
while introducing the independent I&I domain model.

Before replacing or changing existing data structures:

1.  Inspect current migrations and actual Supabase schema.
2.  Inventory existing routes, server actions, API handlers and
    components.
3.  Identify existing data and production dependencies.
4.  Map reusable infrastructure separately from old product-domain
    assumptions.
5.  Design the I&I schema through new migrations.
6.  Plan any required data migration explicitly.
7.  Avoid destructive changes until records and dependencies are
    understood.

Do not assume that old `programs` tables are the correct I&I cohort
model.

Do not rename tables blindly or delete legacy structures merely because
the public terminology has changed.

# 17. Implementation Sequence

The following sequence is recommended. Detailed task IDs, estimates and
acceptance criteria belong in the separate implementation roadmap.

## Stage 1 --- Architecture Foundation

-   Confirm repository structure and existing integrations.
-   Validate environment configuration.
-   Establish shared validation, error and logging patterns.
-   Establish Supabase server/client boundaries.
-   Establish admin authentication and permission checks.
-   Add migration and test conventions.

## Stage 2 --- Core Cohort and Content Domain

-   Cohort schema and services.
-   Cohort configuration validation.
-   Public cohort pages.
-   Site content and FAQ management.
-   Faces and organisation profile relationships.

## Stage 3 --- Registration

-   Form versions and fields.
-   Participant and registration records.
-   Automatic/manual approval.
-   Duplicate policy.
-   Brevo acknowledgement.
-   Admin registration tools.

## Stage 4 --- Attendance

-   Attendance session configuration.
-   Session availability service.
-   Participant search.
-   Identity verification challenge.
-   Transactional attendance recording.
-   Eligibility calculation and admin tools.

## Stage 5 --- Participant Media Services

-   Cloudinary adapter.
-   DP template management.
-   DP generation.
-   Gallery management and central-gallery references.

## Stage 6 --- Certificates

-   Certificate template management.
-   Eligibility snapshots.
-   Automatic/manual issuance.
-   Retry-safe generation.
-   Retrieval.
-   Public verification and revocation.

## Stage 7 --- Partnerships and Payments

-   Organisation and application workflow.
-   Free and in-kind review.
-   Paystack initialization and verification.
-   Webhook event handling.
-   Invitation and communication workflows.
-   Public approved partnership display.

## Stage 8 --- Communications and Operational Hardening

-   Brevo templates and delivery logs.
-   Admin communications tools.
-   Outbox worker and retry dashboard.
-   Audit coverage.
-   Rate limiting and security review.
-   Monitoring and backup checks.

## Stage 9 --- Release Readiness

-   Full end-to-end testing.
-   Responsive and accessibility review.
-   Provider live-mode checks.
-   Production configuration.
-   Smoke tests and rollback plan.

# 18. Decisions Required Before Implementation

The following decisions remain open and must be resolved or explicitly
accepted as proposed defaults.

  -----------------------------------------------------------------------
  Area                    Decision required       Proposed direction
  ----------------------- ----------------------- -----------------------
  Attendance identity     How to prove the        Email one-time
                          participant owns the    verification code
                          selected registration   

  Registration duplicates Can the same person     One active registration
                          register more than once per participant/cohort
                          for one cohort?         

  Attendance policy       How are late and        Cohort-configurable
                          excused records         policy
                          counted?                

  DP access               Must a user be          Confirm with product
                          registered to generate  owner
                          a DP?                   

  Certificate ID          Final public ID format  High-entropy,
                          and suffix length       non-sequential ID

  Certificate reissue     How are                 Supersede old record;
                          corrected/reissued      preserve audit history
                          certificates            
                          represented?            

  Partnership scope       Can an application be   Cohort-specific
                          platform-wide or target published cohort
                          an unpublished cohort?  initially

  Organisation            Can one organisation    Reuse organisation
  relationships           partner with multiple   profile; separate
                          cohorts?                cohort assignments

  Refunds                 What happens when a     Policy approval
                          paid application is     required before live
                          declined?               payments

  WhatsApp                Direct API integration  Admin-managed
                          or admin-managed        contact/workflow
                          communication?          initially

  Admin roles             Final role and          Permission-based matrix
                          permission matrix       approved before release

  Retention               How long are uploads    Define and approve
                          and personal records    before production
                          retained?               
  -----------------------------------------------------------------------

Where a proposed direction is accepted, record it in the project
decision log. Do not silently convert unresolved proposals into fixed
product requirements.

# 19. Architecture Acceptance Criteria

The architecture is ready for implementation planning when:

-   [ ] The application is defined as a modular monolith with clear
    domain boundaries.
-   [ ] The I&I schema is independent of the old Next Mind domain model.
-   [ ] Cohort-specific configuration is validated and versioned where
    needed.
-   [ ] Registration and participant records have defined constraints
    and status transitions.
-   [ ] Attendance has a defined identity safeguard and
    duplicate-prevention constraint.
-   [ ] Attendance eligibility uses applicable sessions and strictly
    greater than 60%.
-   [ ] DP and certificate assets have defined storage and access rules.
-   [ ] Certificate issuance is retry-safe and auditable.
-   [ ] Certificate retrieval and verification do not expose private
    data.
-   [ ] Partnership application and payment states are separate.
-   [ ] Paystack webhooks are authenticated and idempotent.
-   [ ] Admin authentication, permissions and RLS responsibilities are
    documented.
-   [ ] Provider integrations are isolated behind server-side adapters.
-   [ ] Environment and public URL configuration are defined.
-   [ ] Background jobs have retry, idempotency and failure handling.
-   [ ] Testing and deployment requirements are documented.
-   [ ] Open decisions are resolved or explicitly accepted as
    implementation assumptions.

# 20. Final Architecture Direction

I&I should be implemented as a server-first, modular Next.js application
backed by Supabase Postgres, with Cloudinary, Brevo and Paystack
integrated through isolated server-side adapters.

The database remains the source of truth for cohorts, registrations,
attendance, certificates, partnerships and publication state.
Cohort-specific configuration enables different editions to operate
without hardcoding one programme format into the application.

The system should not become a collection of unrelated tools or an
oversized LMS. It should be a coherent platform with clear domain
boundaries, simple participant experiences, strong administrator
controls and reliable operational workflows.

**Product Brief defines what I&I must do. This architecture defines how
the application should do it. The implementation roadmap will define the
order in which it is built.**

------------------------------------------------------------------------

**END OF ARCHITECTURE & IMPLEMENTATION SPECIFICATION v1.0**
