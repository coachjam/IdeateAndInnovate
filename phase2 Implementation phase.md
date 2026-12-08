# Phase 2 Implementation Report — Design System Rollout, Public Site Core, Cohorts, Content & Faces of I&I

**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Phase Specification:** `phase2.md`  
**Implementation Status:** Completed & Verified  
**Target Environment Compatibility:** Next.js 15 App Router, Shared Supabase PostgreSQL (`ii` schema), Supavisor Pooler (`prepare: false`), Ephemeral In-Memory Fallback (`ALLOW_MEMORY_DB=true` in non-production only)

---

## 1. Executive Summary

Phase 2 delivers the complete public editorial platform and dynamic cohort content architecture under `schema ii`, upgrading the homepage (`/`), deploying dedicated public routes (`/cohorts`, `/cohorts/[slug]`, `/1.0`, `/about`, `/aurelith`, `/community`, `/faqs`, `/legal/privacy`, `/legal/terms`), establishing icon-first navigation and zero-pill visual discipline, implementing strict IANA timezone conversion (`UTC` storage + timezone-aware display), building state-aware participant service visibility (`Attendance` hidden prior to cohort start; `Get Certificate` hidden prior to `certificateReleaseAt`), eliminating duplicate person/organisation cards across multi-role cohort assignments, and shipping four permission-gated Admin Console modules (`Cohorts v2`, `Faces of I&I`, `Site Content`, and `Platform Settings`) — all while keeping legacy `/programs`, `/register`, `/partner`, `/contact`, `/auth`, and `/api/trpc/*` workflows intact.

---

## 2. Files Added, Modified & Verified

### 2.1 Database Schema & Migration SQL
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `src/shared/db/schema/ii.ts` | Modified | Extended `iiSchema` with 7 Phase 2 enums (`cohort_status`, `registration_mode`, `certificate_issuance_mode`, `dp_access_policy`, `cohort_person_category`, `cohort_org_category`, `org_profile_status`) and all 10 Phase 2 tables (`ii.cohorts`, `ii.cohort_configurations`, `ii.cohort_announcements`, `ii.cohort_faqs`, `ii.people`, `ii.organisations`, `ii.cohort_people`, `ii.cohort_organisations`, `ii.site_settings`, `ii.site_faqs`). |
| `supabase/migrations/0002_phase2_ii_cohorts_people_content.sql` | Added | Idempotent Phase 2 SQL migration creating enums, 10 `ii.*` tables, foreign keys, indexes, RLS enabled on every table, published-only `SELECT` policies for `anon`/`authenticated`, and RBAC-gated admin write policies (`ii.current_admin_has_permission(...)`). Zero `public.*` DDL. |

### 2.2 Shared Validation & Domain Modules (`src/shared/*`, `src/modules/*`)
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `src/shared/validation/timezone.ts` | Added | IANA timezone validation (`isValidIanaTimezone`), DST-safe local datetime conversion (`localDateTimeToUtc`), `<input type="datetime-local">` formatting (`utcToLocalDateTimeInput`), and explicit labeled display (`formatInCohortTimezone`). |
| `src/modules/cohorts/schemas.ts` | Added | Strict Zod schemas for `page_sections`, `participant_services`, `attendance_policy`, `certificate_policy`, cohort create/update payloads, announcements, and cohort FAQs, plus `DEFAULT_PAGE_SECTIONS` and `DEFAULT_PARTICIPANT_SERVICES`. |
| `src/modules/cohorts/actions.ts` | Added | Client-safe domain logic: `resolveCohortPublicActions()` (enforcing pre-start `Attendance` suppression and pre-release `Certificate` suppression), `resolveVisibleCohortSections()` (enforcing admin section visibility, order, and empty-section pruning), `groupCohortPeopleWithoutDuplicates()`, and `groupCohortOrganisationsWithoutDuplicates()`. |
| `src/modules/cohorts/service.ts` | Added | Public cohort listing (`listPublicCohorts` excluding `draft` rows), slug loader (`getPublicCohortBySlug`), admin cohort CRUD (`createCohort`, `updateCohortAndConfig`), and announcements/FAQs mutations backed by `withTransaction()` + `recordAuditEvent()`. |
| `src/modules/people/service.ts` | Added | Faces of I&I service managing `ii.people`, `ii.organisations`, multi-role assignments (`ii.cohort_people`, `ii.cohort_organisations`), and homepage person highlights (`listPublishedPeopleHighlight`). |
| `src/modules/content/service.ts` | Added | Global `ii.site_settings` loader/updater (sourcing verified Aurelith/Community URLs strictly from settings/env without inventing URLs) and `ii.site_faqs` CRUD with audit logging. |
| `src/modules/administration/memoryStorePhase2.ts` & `memoryStore.ts` | Added / Modified | Cohesive pre-seeded Phase 2 fallback data (`Ideate & Innovate 1.0` at slug `1.0`, default site settings, and baseline platform FAQs) for local/test runs when `DATABASE_URL` is absent. |
| `src/modules/cohorts/phase2.cohorts.test.ts` | Added | Vitest unit & integration suite covering timezone DST conversions, state-aware action gating, multi-role person/org deduplication, empty-section suppression, RBAC + CSRF enforcement, draft isolation, audit entries, and `ii.*` SQL/RLS isolation. |

### 2.3 API Route Handlers (`app/api/admin/*`)
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `app/api/admin/cohorts/route.ts` | Added | `GET`, `POST`, and `PATCH` handlers enforcing `isSameOriginRequest`, `cohorts.read`, `cohorts.create`, `cohorts.update`, and `cohorts.publish` permissions. |
| `app/api/admin/people/route.ts` | Added | `GET`, `POST`, `PATCH`, and `DELETE` handlers enforcing `isSameOriginRequest` and `people.manage` across people, organisations, and cohort assignments. |
| `app/api/admin/content/route.ts` | Added | `GET`, `PATCH`, `POST`, and `DELETE` handlers enforcing `isSameOriginRequest`, separating `content.manage` fields (hero, featured cohort, Aurelith/Community links, FAQs) from `settings.manage` fields (support channels & financial defaults). |

### 2.4 Public Chrome, Reusable UI & Zero-Pill Cleanup
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `client/src/components/programs/SiteHeaderClient.tsx` | Modified | Upgraded header navigation to icon-first links (`Home`, `Cohorts`, `About`, `Partner`, `FAQs`, `Contact`) plus expanded mobile navigation (`Aurelith`, `Community`) while preserving clean single-row layout and `BrandLogo` + `ThemeToggle`. |
| `client/src/components/programs/SiteHeader.tsx` | Modified | Made `PageShell` async Server Component loading live `supportEmail` from `getSiteSettings()` and upgraded the footer into a structured 4-column architectural directory (`Platform`, `Ecosystem`, `Legal`). |
| `client/src/components/programs/ProgramCard.tsx`, `client/src/pages/Programs.tsx`, `app/programs/[slug]/page.tsx`, `client/src/pages/Register.tsx`, `client/src/pages/admin/ProgramsAdmin.tsx`, `SpeakersAdmin.tsx`, `InboxAdmin.tsx`, `RemindersAdmin.tsx` | Modified | Removed static `rounded-full` status/tag capsule badges and decorative status dots across cards, filters, and admin rows; added leading Lucide icons to directory tabs. |
| `client/src/components/public/FaqAccordion.tsx` | Added | Accessible interactive FAQ accordion using `lucide-react` icons. |
| `client/src/components/public/CohortCard.tsx` | Added | Reusable cohort card displaying edition label, status tag, theme, summary, explicit IANA timezone schedule, and `View cohort` / `Register` actions. |
| `client/src/pages/CohortsDirectory.tsx` | Added | Client filterable directory with icon-first tabs (`All cohorts`, `Upcoming`, `Active`, `Completed`, `Archived`). |
| `client/src/components/public/CohortDetailView.tsx` | Added | Dynamic cohort experience rendering ordered non-empty `visibleSections`, state-aware participant services, deduplicated `Faces of this cohort` and `Partners/Sponsors/Affiliates` cards, announcements, and FAQs. |

### 2.5 Public App Router Pages & Sitemap
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `app/page.tsx` | Modified | Upgraded Homepage (`/`): Hero without generic capsule badge, About I&I overview, Value Pillars (`Imagine`, `Create`, `Innovate`), Explore Cohorts (`CohortCard`), Who I&I Is Built For, Approach (`Discover → Participate → Experiment → Grow`), Faces & Community Highlights, Interactive FAQs preview, and Final Partner/Contact CTA. |
| `app/cohorts/page.tsx` | Added | Public cohorts directory powered by `listPublicCohorts()`. |
| `app/cohorts/[slug]/page.tsx` | Added | Dynamic public cohort page with Event JSON-LD and draft exclusion (`notFound()` when unpublished/draft). |
| `app/1.0/page.tsx` | Added | Direct canonical route for `Ideate & Innovate 1.0`. |
| `app/about/page.tsx` | Added | Dedicated About I&I editorial page. |
| `app/aurelith/page.tsx` | Added | Dedicated Organised by Aurelith page (`Aure/Aureus + Lith`), rendering verified external link only when configured in `ii.site_settings` / env. |
| `app/community/page.tsx` | Added | Dedicated Aurelian Community page clarifying that cohort participation does not guarantee automatic membership and linking externally only when configured. |
| `app/faqs/page.tsx` | Added | Full platform FAQ directory grouped with categories. |
| `app/legal/privacy/page.tsx` & `app/legal/terms/page.tsx` | Added | Official Privacy Policy and Terms of Use pages for I&I & Aurelith. |
| `app/sitemap.ts` | Modified | Added `/cohorts`, `/1.0`, `/about`, `/aurelith`, `/community`, `/faqs`, `/legal/privacy`, `/legal/terms`, and dynamic `/cohorts/[slug]` entries alongside legacy `/programs/*`. |

### 2.6 Admin Console v2 Modules
| Path | Action | Reason & Effect |
| :--- | :--- | :--- |
| `client/src/pages/admin/CohortsV2Admin.tsx` | Added | Admin Module `#2`: full CRUD, IANA timezone conversion, section ordering/visibility toggles, service gates, announcements, and cohort FAQs. |
| `client/src/pages/admin/FacesAdmin.tsx` | Added | Admin Module `#11`: manage `ii.people`, `ii.organisations`, and cohort role assignments (`speaker`, `host`, `contributor`, `special_guest`, `iconic_face`, `partner`, `sponsor`, `affiliate`). |
| `client/src/pages/admin/SiteContentV2Admin.tsx` | Added | Admin Module `#13`: edit homepage hero/about copy, featured cohort, official Aurelith & Community URLs, and global platform FAQs. |
| `client/src/pages/admin/PlatformSettingsAdmin.tsx` | Added | Admin Module `#14`: manage global support email/WhatsApp and financial contribution defaults (`defaultCurrency`, `defaultMinimumContributionKobo`). |
| `client/src/pages/Admin.tsx` | Modified | Wired v2 modules into `Cohorts`, `Faces of I&I`, `Site content`, and `Platform settings` (`settings.manage`), keeping clean toggles to legacy admin panels (`/programs`, legacy speakers, legacy community links) for zero-breakage migration. |

---

## 3. Security, Privacy & Verification Summary

- **Database Isolation:** All 10 Phase 2 tables live exclusively in `schema ii` (`0002_phase2_ii_cohorts_people_content.sql`), with RLS enabled and `SELECT` policies restricted to non-draft/published rows.
- **Draft Privacy:** Public loaders (`listPublicCohorts`, `getPublicCohortBySlug`) filter `status <> 'draft'` and `publishedAt IS NOT NULL`; `/cohorts/[slug]` calls `notFound()` for drafts.
- **CSRF & RBAC:** All state-changing admin Route Handlers enforce `isSameOriginRequest`, granular permissions (`cohorts.create`, `cohorts.update`, `cohorts.publish`, `people.manage`, `content.manage`, `settings.manage`), Zod input validation, and append-only sanitized `ii.audit_logs` records.
- **External Link Integrity:** Official Aurelith and Aurelian Community links are never fabricated; when unconfigured in `ii.site_settings` or environment variables, public pages show a neutral informational notice instead of broken or placeholder links.
- **Verification Executed:**
  - `npm run check` (`tsc --noEmit && tsc -p tsconfig.test.json --noEmit`): **Passed**
  - `npm test` (10 test files, 48 tests including `phase2.cohorts.test.ts`): **Passed**
  - `compile_applet` & `lint_applet`: **Passed**
