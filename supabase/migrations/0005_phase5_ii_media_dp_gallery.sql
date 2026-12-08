-- Phase 5: Cloudinary Media Infrastructure, Display Picture (DP) Studio & Cohort/Central Galleries
-- Strictly isolated inside `ii` schema with Row-Level Security on every table.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'upload_purpose' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.upload_purpose AS ENUM (
      'dp_template',
      'dp_portrait',
      'dp_generated',
      'gallery',
      'certificate_template',
      'certificate_generated',
      'portrait',
      'org_logo'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'moderation_state' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.moderation_state AS ENUM ('pending', 'approved', 'rejected', 'archived');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'resource_type' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.resource_type AS ENUM ('image', 'video');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'dp_gen_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.dp_gen_status AS ENUM ('queued', 'completed', 'failed');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'dp_access_policy' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.dp_access_policy AS ENUM ('open', 'registered_only');
  END IF;
END
$$;

-- 1. Media Assets Catalog (Single source of truth for Cloudinary assets)
CREATE TABLE IF NOT EXISTS ii.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'cloudinary',
  provider_asset_id text NOT NULL UNIQUE,
  resource_type ii.resource_type NOT NULL DEFAULT 'image',
  format text NOT NULL DEFAULT 'png',
  secure_url text NOT NULL,
  width integer,
  height integer,
  bytes integer NOT NULL DEFAULT 0,
  alt_text text,
  upload_purpose ii.upload_purpose NOT NULL DEFAULT 'gallery',
  moderation_state ii.moderation_state NOT NULL DEFAULT 'approved',
  uploaded_by_admin_id uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_media_assets_purpose
  ON ii.media_assets (upload_purpose);
CREATE INDEX IF NOT EXISTS idx_ii_media_assets_moderation
  ON ii.media_assets (moderation_state);

-- 2. Cohort Media (Per-cohort gallery and showcase highlights)
CREATE TABLE IF NOT EXISTS ii.cohort_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  media_asset_id uuid NOT NULL REFERENCES ii.media_assets (id) ON DELETE CASCADE,
  title text,
  caption text,
  description text,
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_cohort_media_published
  ON ii.cohort_media (cohort_id, is_published, display_order);

-- 3. Central Gallery Items (Cross-cohort curated feed without duplicating Cloudinary files)
CREATE TABLE IF NOT EXISTS ii.central_gallery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_media_id uuid NOT NULL UNIQUE REFERENCES ii.cohort_media (id) ON DELETE CASCADE,
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  featured_note text,
  added_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_central_gallery_published
  ON ii.central_gallery_items (is_published, display_order);

-- 4. DP Templates (Cohort Display Picture generator configurations)
CREATE TABLE IF NOT EXISTS ii.dp_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  version_number integer NOT NULL DEFAULT 1,
  name text NOT NULL,
  template_asset_id uuid NOT NULL REFERENCES ii.media_assets (id) ON DELETE RESTRICT,
  canvas_width integer NOT NULL DEFAULT 1200,
  canvas_height integer NOT NULL DEFAULT 1200,
  placement_config jsonb NOT NULL,
  default_share_text text NOT NULL DEFAULT 'Proudly attending Ideate & Innovate! Join me.',
  is_published boolean NOT NULL DEFAULT false,
  isActive boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_dp_templates_active
  ON ii.dp_templates (cohort_id, isActive, is_published);

-- 5. DP Generation Requests (Audit log and tracking for DP generation)
CREATE TABLE IF NOT EXISTS ii.dp_generation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  dp_template_id uuid NOT NULL REFERENCES ii.dp_templates (id) ON DELETE CASCADE,
  registration_id uuid REFERENCES ii.registrations (id) ON DELETE SET NULL,
  display_name text NOT NULL,
  source_portrait_asset_id uuid NOT NULL REFERENCES ii.media_assets (id) ON DELETE CASCADE,
  generated_asset_id uuid REFERENCES ii.media_assets (id) ON DELETE SET NULL,
  status ii.dp_gen_status NOT NULL DEFAULT 'queued',
  error_message text,
  request_ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_ii_dp_gen_cohort
  ON ii.dp_generation_requests (cohort_id, created_at);

-- Row Level Security across all Phase 5 `ii.*` tables
ALTER TABLE ii.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.cohort_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.central_gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.dp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.dp_generation_requests ENABLE ROW LEVEL SECURITY;

-- Public read policies for anon & authenticated users

-- Media assets: read approved assets associated with published cohort media or active templates
DROP POLICY IF EXISTS ii_public_read_media_assets ON ii.media_assets;
CREATE POLICY ii_public_read_media_assets ON ii.media_assets
  FOR SELECT TO anon, authenticated
  USING (
    moderation_state = 'approved'
    AND (
      EXISTS (
        SELECT 1 FROM ii.cohort_media cm
        JOIN ii.cohorts c ON c.id = cm.cohort_id
        WHERE cm.media_asset_id = media_assets.id
          AND cm.is_published = true
          AND c.status <> 'draft'
      )
      OR EXISTS (
        SELECT 1 FROM ii.dp_templates dt
        JOIN ii.cohorts c ON c.id = dt.cohort_id
        WHERE dt.template_asset_id = media_assets.id
          AND dt.is_published = true
          AND dt.isActive = true
          AND c.status <> 'draft'
      )
    )
  );

-- Cohort media: read published items for non-draft cohorts
DROP POLICY IF EXISTS ii_public_read_cohort_media ON ii.cohort_media;
CREATE POLICY ii_public_read_cohort_media ON ii.cohort_media
  FOR SELECT TO anon, authenticated
  USING (
    is_published = true
    AND EXISTS (
      SELECT 1 FROM ii.cohorts c
      WHERE c.id = cohort_id AND c.status <> 'draft'
    )
  );

-- Central gallery items: read published items whose cohort media and cohort are published
DROP POLICY IF EXISTS ii_public_read_central_gallery ON ii.central_gallery_items;
CREATE POLICY ii_public_read_central_gallery ON ii.central_gallery_items
  FOR SELECT TO anon, authenticated
  USING (
    is_published = true
    AND EXISTS (
      SELECT 1 FROM ii.cohort_media cm
      JOIN ii.cohorts c ON c.id = cm.cohort_id
      WHERE cm.id = cohort_media_id
        AND cm.is_published = true
        AND c.status <> 'draft'
    )
  );

-- DP templates: read active and published templates for non-draft cohorts
DROP POLICY IF EXISTS ii_public_read_dp_templates ON ii.dp_templates;
CREATE POLICY ii_public_read_dp_templates ON ii.dp_templates
  FOR SELECT TO anon, authenticated
  USING (
    is_published = true
    AND isActive = true
    AND EXISTS (
      SELECT 1 FROM ii.cohorts c
      WHERE c.id = cohort_id AND c.status <> 'draft'
    )
  );

-- Administrator management policies (scoped via ii.current_admin_has_permission)
DROP POLICY IF EXISTS ii_admin_manage_media_assets ON ii.media_assets;
CREATE POLICY ii_admin_manage_media_assets ON ii.media_assets
  FOR ALL TO authenticated
  USING (
    ii.current_admin_has_permission('gallery.manage')
    OR ii.current_admin_has_permission('dp.manage')
  )
  WITH CHECK (
    ii.current_admin_has_permission('gallery.manage')
    OR ii.current_admin_has_permission('dp.manage')
  );

DROP POLICY IF EXISTS ii_admin_manage_cohort_media ON ii.cohort_media;
CREATE POLICY ii_admin_manage_cohort_media ON ii.cohort_media
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('gallery.manage'))
  WITH CHECK (ii.current_admin_has_permission('gallery.manage'));

DROP POLICY IF EXISTS ii_admin_manage_central_gallery ON ii.central_gallery_items;
CREATE POLICY ii_admin_manage_central_gallery ON ii.central_gallery_items
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('gallery.manage'))
  WITH CHECK (ii.current_admin_has_permission('gallery.manage'));

DROP POLICY IF EXISTS ii_admin_manage_dp_templates ON ii.dp_templates;
CREATE POLICY ii_admin_manage_dp_templates ON ii.dp_templates
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('dp.manage'))
  WITH CHECK (ii.current_admin_has_permission('dp.manage'));

DROP POLICY IF EXISTS ii_admin_manage_dp_gen_requests ON ii.dp_generation_requests;
CREATE POLICY ii_admin_manage_dp_gen_requests ON ii.dp_generation_requests
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('dp.manage'))
  WITH CHECK (ii.current_admin_has_permission('dp.manage'));
