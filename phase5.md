# Phase 5 Specification — Cloudinary Media Infrastructure, Display Picture (DP) Studio & Galleries

**File:** `phase5.md`  
**Product:** IDEATE & INNOVATE (**I&I**) — Organised by **Aurelith**  
**Status:** Pending Phase 4  
**Depends On:** `phase1.md`, `phase2.md`, `product brief.md` (§6.7, §10, §12), `architecture-implementation.md` (§5.5, §5.9, §7.2, §9.5)  
**Implementation Report Required On Completion:** `phase5 Implementation phase.md` (repo root)

---

## 1. Objective

Introduce the server-side **Cloudinary** media provider adapter and signed-upload pipeline, deliver the **Get DP** mobile-first Display Picture generator + **Admin Module #5 (DP Studio)**, and build **Cohort Galleries** + the **Central Gallery (`/gallery`)** referencing shared media records without file duplication (**Admin Module #9**).

---

## 2. Scope & Deliverables

### 2.1 Environment & Cloudinary Provider Adapter (`src/shared/media`)
- Configure server-only credentials (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) validated via `src/shared/config/env.ts`—**never expose `CLOUDINARY_API_SECRET` to the browser**.
- Implement `MediaStorageAdapter` (`createSignedUploadParams`, `uploadServerBuffer`, `deleteAsset`, `buildDeliveryUrl`, `verifyAssetMetadata`):
  - Enforce structured, environment-scoped folders so staging/dev/production and sibling apps never collide:
    - `ii/{env}/dp/templates/{cohortId}/...`
    - `ii/{env}/dp/portraits/{cohortId}/...`
    - `ii/{env}/dp/generated/{cohortId}/...`
    - `ii/{env}/gallery/{cohortId}/...`
    - `ii/{env}/organisations/...` and `ii/{env}/people/...`
  - **Never** embed participant emails, phone numbers, or raw personal data inside Cloudinary `public_id` strings (use UUID/random opaque IDs).
  - Route `/api/media/cloudinary-signature` validates upload intent, permissions (or DP public rate-limited quota), allowed MIME types (`image/jpeg`, `image/png`, `image/webp`, and approved gallery video formats), and max file size before returning signed parameters.

### 2.2 Database Schema (`ii` Schema)
1. **Media & Galleries:**
   - `ii.media_assets`: `id` (uuid PK), `provider` (text default `"cloudinary"`), `provider_asset_id` (text UNIQUE), `resource_type` (`image` | `video`), `format` (text), `secure_url` (text), `width` (integer nullable), `height` (integer nullable), `bytes` (integer), `alt_text` (text nullable), `upload_purpose` (`dp_template` | `dp_portrait` | `dp_generated` | `gallery` | `certificate_template` | `certificate_generated` | `portrait` | `org_logo`), `moderation_state` (`pending` | `approved` | `rejected` | `archived`), `uploaded_by_admin_id` (uuid nullable), `expires_at` (timestamptz nullable for transient DP source retention), `created_at`, `updated_at`.
   - `ii.cohort_media`: `id` (uuid PK), `cohort_id` (uuid FK → `ii.cohorts.id`), `media_asset_id` (uuid FK → `ii.media_assets.id`), `title` (text nullable), `caption` (text nullable), `description` (text nullable), `display_order` (integer default 0), `is_published` (boolean default false), `published_at` (timestamptz nullable), `created_by`, `created_at`, `updated_at`.
   - `ii.central_gallery_items`: `id` (uuid PK), `cohort_media_id` (uuid FK UNIQUE → `ii.cohort_media.id`), `display_order` (integer default 0), `is_published` (boolean default true), `featured_note` (text nullable), `added_by`, `created_at`. *(References `cohort_media` directly—never duplicates the file in Cloudinary.)*
2. **Display Picture (DP) Studio:**
   - `ii.dp_templates`: `id` (uuid PK), `cohort_id` (uuid FK → `ii.cohorts.id`), `version_number` (integer), `name` (text), `template_asset_id` (uuid FK → `ii.media_assets.id`), `canvas_width` (integer), `canvas_height` (integer), `placement_config` (jsonb validated schema using **normalized 0..1 coordinates** `{ portrait: { x, y, width, height, shape, objectFit, borderRadius }, name: { x, y, maxWidth, fontFamily, fontSizeRatio, fontWeight, color, align, uppercase } }`), `default_share_text` (text), `is_published` (boolean default false), `is_active` (boolean default false), `created_by`, `created_at`, `updated_at`.
   - `ii.dp_generation_requests`: `id` (uuid PK), `cohort_id` (uuid FK), `dp_template_id` (uuid FK), `registration_id` (uuid FK nullable), `display_name` (text), `source_portrait_asset_id` (uuid FK → `ii.media_assets.id`), `generated_asset_id` (uuid FK nullable → `ii.media_assets.id`), `status` (`queued` | `completed` | `failed`), `error_message` (text nullable), `request_ip_hash` (text), `created_at`, `completed_at`.
3. **RLS & Privacy Rules:**
   - Public `SELECT` on `ii.cohort_media` & `ii.central_gallery_items` restricted strictly to `is_published = true`.
   - Uploaded DP source portraits (`dp_portrait`) and generated outputs (`dp_generated`) are **never** exposed in public directory queries; users only access their own returned download URL/stream from their request response.

### 2.3 Get DP Experience (`/get-dp` & `/cohorts/[slug]/dp`)
- **Configurable Eligibility Policy:** Supports `cohort_configurations.dp_access_policy` (`open` by default, or `registered_only` requiring email/reference verification when an admin enables restriction for a specific cohort).
- **Mobile-First 2-Field Flow:**
  1. Select cohort (preselected when launched from `/cohorts/[slug]`).
  2. Upload portrait (client-side preview/crop validation + size limit e.g. max `5MB` JPG/PNG/WebP).
  3. Enter preferred display name.
- **Generation & Sharing:**
  - Server/Cloudinary compositing (or validated server canvas/Cloudinary overlay pipeline outputting high-res PNG/JPG stored via `ii.media_assets` + `ii.dp_generation_requests`) ensuring identical pixel accuracy across mobile and desktop devices.
  - Preview rendered image + single-tap **Download DP** CTA + prewritten sharing message box with icon-first **Copy** button (`Copy` / `Check` state).
  - Rate-limit regeneration per IP/session to prevent abuse; mark transient source portraits with retention policy metadata (`expires_at`) for scheduled cleanup.

### 2.4 Public Gallery Experiences
- **Cohort Gallery (on `/cohorts/[slug]` & `/cohorts/[slug]/gallery`):** Displays published photographs and videos for that cohort with responsive lightbox/media viewer, captions, and video playback. Empty galleries suppress the gallery section cleanly.
- **Central Gallery (`/gallery`):** Showcases curated `ii.central_gallery_items` across editions with filter by cohort (`All Cohorts` + published cohorts), respecting Dark/Light surfaces and Next `<Image>` optimization rules (`next.config.ts` `res.cloudinary.com` remotePattern registered cleanly).

### 2.5 Admin Modules (#5 DP Studio & #9 Gallery Management)
- **#5 DP Studio:** Upload cohort DP artwork to Cloudinary, interactive visual placement preview using normalized coordinates for portrait box (square/circle crop option) and participant name box (alignment/color/font sizing), live test preview with sample name/photo, default share message editor, template version history, and publish/active toggle.
- **#9 Gallery Management:** Signed multi-file Cloudinary upload scoped to cohort, caption/alt-text/order editor, publish/unpublish toggles, archive/remove action, and 1-click **Feature in Central Gallery** toggle.

---

## 4. Acceptance Criteria

1. Browser never receives `CLOUDINARY_API_SECRET`; all uploads validate MIME type, file size, and signed signature on the server.
2. Administrators can upload a DP template, configure portrait/name normalized coordinates, preview it, and publish it without developer involvement.
3. Participants on mobile (`360px`) can upload a portrait, enter a name, preview, download their generated DP, and copy the share caption cleanly.
4. Central Gallery (`/gallery`) references `cohort_media` without creating duplicate files in Cloudinary.
5. Unpublished gallery media and private DP source portraits are inaccessible from anonymous public endpoints/queries.

---

## 5. Testing & Verification Requirements

- **Unit Tests:** Normalized coordinate schema validation (`0..1` bounds), Cloudinary folder/public-ID generator (confirming zero PII in asset IDs), upload MIME/size validator, `dp_access_policy` check.
- **Integration Tests:** `/api/media/cloudinary-signature` auth & validation rejections, DP generation pipeline recording `ii.dp_generation_requests` + `ii.generated_assets`, Central Gallery referencing without file duplication, unpublished media filtering.
- **E2E / UI Tests:** `/get-dp` mobile generation & copy-share-text flow; `/gallery` filter & lightbox in Dark and Light modes.

---

## 6. Post-Implementation Deliverable (Mandatory)

Upon completion, create `phase5 Implementation phase.md` at the repository root documenting what changed, why, Cloudinary integration details & `next.config.ts` image config updates, DP coordinate/retention policies, schema additions, and verification outputs.
