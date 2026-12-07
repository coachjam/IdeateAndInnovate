# Phase 2 Specification — Design System Rollout, Public Site Core, Cohorts, Content & Faces of I&I

**File:** `phase2.md`  
**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Status:** Pending Phase 1  
**Depends On:** `phase1.md`, `product brief.md` (§1–7, §13), `architecture-implementation.md` (§5.2, §5.8, §6.4, §8.3), `design.md`  
**Implementation Report Required On Completion:** `phase2 Implementation phase.md` (repo root)

---

## 1. Objective

Deliver the complete public brand website architecture defined in `product brief.md` and `design.md`, establish the independent **Cohorts** domain (`ii.cohorts`, `ii.cohort_configurations`, `ii.cohort_announcements`, `ii.cohort_faqs`) separate from legacy `public.programs`, launch **Faces of I&I** (`ii.people`, `ii.organisations`, cohort assignments), and expose **Admin Modules #2 (Cohorts), #11 (Faces of I&I), #13 (Site Content), and #14 (Settings)**.

---

## 2. Design & UX Rules Applied (`design.md`)

- **Icon-First Navigation & Toggles:** Upgrade desktop & mobile public headers (`SiteHeaderClient.tsx`) so every navigation link leads with a crisp `lucide-react` icon (`Home`, `Cohorts`, `Gallery`, `Partner`, `About`, `Contact`, plus quick participant service links). Keep `<ThemeToggle />` and mobile menu buttons icon-only with `aria-label` + `title`.
- **Zero Generic Capsule Badges:** Remove remaining `rounded-full` status/tag capsules (e.g., on `ProgramCard.tsx`, `Programs.tsx`, `Register.tsx`) and replace with clean `rounded-md` / `rounded-lg` architectural badges or inline micro-dots + label text.
- **Strict Brand Palette & Modes:** Preserve `--ii-logo-gradient`, `--ii-ice-blue-gradient`, and `#FFFFFF` across Dark (`html.dark`) and Light (`html.light`) modes, unframed `<BrandLogo />`, and 3-layer `<FloatingLogoBackground />`.
- **Non-LMS Positioning:** No student login links, lesson progress bars, or internal resource portals anywhere in the public or cohort views.

---

## 3. Scope & Deliverables

### 3.1 Database Schema (`ii` Schema)
1. **Cohorts & Configuration:**
   - `ii.cohorts`: `id` (uuid PK), `slug` (text UNIQUE), `title`, `edition_label`, `theme`, `summary`, `description`, `objectives` (jsonb string[]), `audience` (jsonb string[]), `eligibility` (jsonb string[]), `delivery_mode` (text), `timezone` (text IANA, default `"Africa/Lagos"`), `status` (enum `ii_cohort_status`: `draft` | `upcoming` | `active` | `completed` | `archived`), `starts_at` (timestamptz nullable), `ends_at` (timestamptz nullable), `registration_opens_at` (timestamptz nullable), `registration_closes_at` (timestamptz nullable), `published_at` (timestamptz nullable), `cover_image_url` (text nullable), `seo_title`, `seo_description`, `created_by`, `updated_by`, `created_at`, `updated_at`.
   - `ii.cohort_configurations`: `cohort_id` (uuid PK/FK UNIQUE → `ii.cohorts.id`), `registration_mode` (`automatic` | `manual`, default `automatic`), `attendance_enabled` (boolean), `attendance_policy` (jsonb validated schema), `certificate_issuance_mode` (`automatic` | `manual`), `certificate_release_at` (timestamptz nullable), `certificate_policy` (jsonb validated schema), `dp_enabled` (boolean), `dp_access_policy` (`open` | `registered_only`), `gallery_enabled` (boolean), `partnership_enabled` (boolean), `page_sections` (jsonb ordered section visibility config), `participant_services` (jsonb service release/visibility config), `official_group_link` (text nullable), `official_channel_link` (text nullable), `created_at`, `updated_at`.
   - `ii.cohort_announcements`: `id`, `cohort_id` (FK), `title`, `body`, `is_published`, `published_at`, `display_order`, `created_by`, `created_at`, `updated_at`.
   - `ii.cohort_faqs`: `id`, `cohort_id` (FK nullable — nullable allows global platform FAQs or separate `ii.site_faqs` table), `question`, `answer`, `display_order`, `is_published`, `created_at`, `updated_at`.
2. **Faces of I&I & Organisations:**
   - `ii.people`: `id` (uuid PK), `full_name`, `normalized_name`, `portrait_asset_url`, `portrait_asset_id` (nullable until Phase 5 Cloudinary), `role_designation`, `bio`, `website_url`, `social_links` (jsonb), `is_published` (boolean), `created_at`, `updated_at`.
   - `ii.organisations`: `id` (uuid PK), `official_name`, `normalized_name` (indexed), `logo_asset_url`, `logo_asset_id`, `website_url`, `official_social_links` (jsonb), `approved_description`, `profile_status` (`draft` | `approved` | `published` | `archived`), `created_at`, `updated_at`.
   - `ii.cohort_people`: `id` (uuid PK), `cohort_id` (FK), `person_id` (FK), `category` (`speaker` | `host` | `contributor` | `special_guest` | `iconic_face`), `role_title`, `session_topic`, `display_order`, `published` (boolean). *(Allows one person to hold multiple roles across/within a cohort without duplicating `ii.people`.)*
   - `ii.cohort_organisations`: `id` (uuid PK), `cohort_id` (FK), `organisation_id` (FK), `category` (`partner` | `sponsor` | `affiliate`), `role_title`, `display_order`, `published` (boolean).
3. **Site Content & Platform Settings:**
   - `ii.site_settings`: `id`, `featured_cohort_id` (FK nullable), `hero_headline` (default `"Learn. Build. Innovate."`), `hero_subheadline`, `about_short_text`, `support_email`, `support_whatsapp`, `aurelith_website_url`, `aurelith_social_links` (jsonb), `aurelian_community_url`, `default_minimum_contribution_kobo` (integer nullable), `default_currency` (text default `"NGN"`), `updated_by`, `updated_at`.
   - `ii.site_faqs`: `id`, `question`, `answer`, `category`, `display_order`, `is_published`, `created_at`, `updated_at`.
4. **Indexes & RLS:**
   - Index `cohorts(status, published_at)`, `cohort_people(cohort_id, published, display_order)`, `cohort_organisations(cohort_id, published, display_order)`.
   - RLS `SELECT` policies allowing anonymous read **only** for `published` / non-draft records (via explicit column/view projections).

### 3.2 Domain Module (`src/modules/cohorts`, `src/modules/people`, `src/modules/content`)
- Zod validation schemas for `cohort_configurations.page_sections` and `participant_services`—never consume unvalidated JSONB.
- **Timezone Conversion Helper (`src/shared/validation/timezone.ts`):** Convert admin local date/time inputs using the cohort's IANA timezone (`cohort.timezone`) into UTC `timestamptz`, and format public views in the cohort's timezone with explicit timezone label.
- **State-Aware Cohort Actions Resolver:** Compute available public actions (`Register`, `Get DP`, `Attendance`, `Get Certificate`, `Gallery`) from cohort status, timestamps, and admin `participant_services` overrides:
  - `Attendance` MUST NOT appear before `starts_at` / cohort start.
  - `Get Certificate` MUST only appear at/after `certificate_release_at`.
- **Empty-Section Suppression:** Cohort page loader strips any section configured off OR having zero published items/content.

### 3.3 Public Pages & Routes (`app/(public)/*` or `app/*`)
1. **Homepage (`/` — `app/page.tsx`):**
   - Hero (`Learn. Build. Innovate.`, supporting text, *Explore Cohorts* + *Discover I&I* CTAs — zero capsule badge).
   - About I&I section & Aurelith link.
   - Our Value Pillars (*Imagine*, *Create*, *Innovate* cards).
   - Explore Cohorts (dynamically published cohorts + status + action).
   - Who I&I Is For & Our Approach (*Discover → Participate → Experiment → Grow*).
   - Gallery Highlights preview, Interactive FAQs accordion, Final CTA, and comprehensive **Footer** (I&I routes, participant services, contact/support, legal links, Aurelith & Aurelian Community links from `ii.site_settings`).
2. **About I&I (`/about`):** What I&I is, vision, mission, philosophy, participant expectations, relationship with Aurelith.
3. **Cohort Directory (`/cohorts` + legacy `/programs` compatibility):** Filter tabs (`All`, `Upcoming`, `Active`, `Completed`, `Archived`) with leading icons; clean cohort cards without capsule pills.
4. **Individual Cohort Page (`/cohorts/[slug]` + `/programs/[slug]` redirect/alias):** Configurable sections (overview, objectives, audience, eligibility, delivery format, schedule, registration panel/CTA, announcements, participant services bar, gallery preview slot, approved partners/sponsors, Faces of I&I grouped safely without duplicate people, cohort FAQs).
5. **Aurelith Attribution (`/aurelith`):** *Aure/Aureus* (gold) + *Lith* (stone), ecosystem role, prominent *Visit Aurelith* external CTA (sourced strictly from verified `ii.site_settings.aurelith_website_url` / env).
6. **Aurelian Community Discovery (`/community`):** Explains training/pathway value, explicitly clarifies participation does not guarantee membership, independent screening occurs externally, and provides *Join the Aurelian Community* external CTA (no internal application DB).
7. **FAQs (`/faqs`) & Legal (`/legal/privacy`, `/legal/terms`):** Structured public pages using semantic `ii` typography and mode-adaptive surfaces.

### 3.4 Admin Console Modules (`/admin`)
- **#2 Cohort Management:** Create/edit cohorts with timezone selector, lifecycle state controls (`draft` → `upcoming` → `active` → `completed` → `archived`), drag/order page sections checklist, participant service release toggles, cohort announcements & FAQs CRUD.
- **#11 Faces of I&I / Profile Management:** Manage `Person` and `Organisation` directories; assign multiple categories/roles to a cohort; reorder display order; publish/unpublish toggles.
- **#13 Site Content:** Manage Homepage copy, featured cohort, FAQs, verified Aurelith/Community URLs, and official social links.
- **#14 Settings:** Manage official support email, support WhatsApp number, default minimum partnership contribution settings, and platform-level toggles.
- Every admin mutation writes a sanitized record to `ii.audit_logs` and enforces `requirePermission()`.

---

## 4. Acceptance Criteria

1. Public header and mobile menu use icon-first navigation with zero decorative capsule badges on homepage or cohort cards.
2. Administrators can configure cohort lifecycle, timezone, section visibility, announcements, FAQs, and Faces of I&I without code edits.
3. Empty cohort sections never render publicly; `Attendance` stays hidden prior to cohort start, and `Get Certificate` stays hidden prior to `certificate_release_at`.
4. `/aurelith` and `/community` render verified external URLs from `ii.site_settings` with zero invented URLs and zero internal community-screening tables.
5. Dark & Light themes preserve WCAG contrast and visual consistency across all new pages on `360px` mobile and `1280px+` desktop.

---

## 5. Testing & Verification Requirements

- **Unit Tests:** Cohort section visibility & empty-section pruning, state-aware action resolver (pre-start `Attendance` hidden, pre-release `Get Certificate` hidden), IANA timezone UTC conversion & DST edge cases, multi-role `cohort_people` grouping without duplicate person cards.
- **Integration Tests:** Cohort creation/publication RBAC (`cohorts.create`, `cohorts.publish`), anonymous read restriction on `draft` cohorts, site settings update audit log verification.
- **UI & Build Verification:** `npm run check`, `npm run lint`, `npm test`, `npm run build` pass cleanly; responsive inspection of `/`, `/cohorts`, `/cohorts/[slug]`, `/about`, `/aurelith`, `/community`, `/faqs`.

---

## 6. Post-Implementation Deliverable (Mandatory)

Upon completion, create `phase2 Implementation phase.md` at the repository root documenting what changed, why, schema additions (`ii.*`), route map updates, UI/icon updates, legacy `/programs` compatibility behaviour, and full test/build verification output.
