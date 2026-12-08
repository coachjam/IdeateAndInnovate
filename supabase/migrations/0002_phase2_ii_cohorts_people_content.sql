-- Phase 2: IDEATE & INNOVATE (I&I) Cohorts, Faces of I&I, Organisations, Site Settings & FAQs
-- Strictly isolated inside PostgreSQL schema `ii`. Legacy `public.*` remains untouched.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'cohort_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.cohort_status AS ENUM ('draft', 'upcoming', 'active', 'completed', 'archived');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'registration_mode' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.registration_mode AS ENUM ('automatic', 'manual');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'issuance_mode' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.issuance_mode AS ENUM ('automatic', 'manual');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'dp_access_policy' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.dp_access_policy AS ENUM ('open', 'registered_only');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'org_profile_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.org_profile_status AS ENUM ('draft', 'approved', 'published', 'archived');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'cohort_person_category' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.cohort_person_category AS ENUM ('speaker', 'host', 'contributor', 'special_guest', 'iconic_face');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'cohort_org_category' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.cohort_org_category AS ENUM ('partner', 'sponsor', 'affiliate');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS ii.cohorts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  edition_label text NOT NULL DEFAULT '',
  theme text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  objectives jsonb NOT NULL DEFAULT '[]'::jsonb,
  audience jsonb NOT NULL DEFAULT '[]'::jsonb,
  eligibility jsonb NOT NULL DEFAULT '[]'::jsonb,
  delivery_mode text NOT NULL DEFAULT 'Hybrid',
  timezone text NOT NULL DEFAULT 'Africa/Lagos',
  status ii.cohort_status NOT NULL DEFAULT 'draft',
  starts_at timestamptz,
  ends_at timestamptz,
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  published_at timestamptz,
  cover_image_url text,
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  created_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  updated_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_cohorts_status_published ON ii.cohorts (status, published_at);

CREATE TABLE IF NOT EXISTS ii.cohort_configurations (
  cohort_id uuid PRIMARY KEY REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  registration_mode ii.registration_mode NOT NULL DEFAULT 'automatic',
  attendance_enabled boolean NOT NULL DEFAULT false,
  attendance_policy jsonb NOT NULL DEFAULT '{"minimumCheckInsRequired":1,"allowSelfCheckIn":true}'::jsonb,
  certificate_issuance_mode ii.issuance_mode NOT NULL DEFAULT 'automatic',
  certificate_release_at timestamptz,
  certificate_policy jsonb NOT NULL DEFAULT '{"requireRegistration":true,"minimumAttendanceCount":1}'::jsonb,
  dp_enabled boolean NOT NULL DEFAULT false,
  dp_access_policy ii.dp_access_policy NOT NULL DEFAULT 'open',
  gallery_enabled boolean NOT NULL DEFAULT false,
  partnership_enabled boolean NOT NULL DEFAULT true,
  page_sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  participant_services jsonb NOT NULL DEFAULT '{"registrationEnabled":true,"registrationLabel":"Register for cohort","attendanceVisible":true,"dpVisible":true,"certificateVisible":true,"galleryVisible":true}'::jsonb,
  official_group_link text,
  official_channel_link text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ii.cohort_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  is_published boolean NOT NULL DEFAULT true,
  published_at timestamptz,
  display_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_cohort_announcements_cohort_order ON ii.cohort_announcements (cohort_id, is_published, display_order);

CREATE TABLE IF NOT EXISTS ii.cohort_faqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  question text NOT NULL,
  answer text NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_cohort_faqs_cohort_order ON ii.cohort_faqs (cohort_id, is_published, display_order);

CREATE TABLE IF NOT EXISTS ii.people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  normalized_name text NOT NULL,
  portrait_asset_url text,
  portrait_asset_id text,
  role_designation text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  website_url text,
  social_links jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_people_normalized_name ON ii.people (normalized_name);

CREATE TABLE IF NOT EXISTS ii.organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  official_name text NOT NULL,
  normalized_name text NOT NULL,
  logo_asset_url text,
  logo_asset_id text,
  website_url text,
  official_social_links jsonb NOT NULL DEFAULT '[]'::jsonb,
  approved_description text NOT NULL DEFAULT '',
  profile_status ii.org_profile_status NOT NULL DEFAULT 'published',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_organisations_normalized_name ON ii.organisations (normalized_name);

CREATE TABLE IF NOT EXISTS ii.cohort_people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  person_id uuid NOT NULL REFERENCES ii.people (id) ON DELETE CASCADE,
  category ii.cohort_person_category NOT NULL DEFAULT 'speaker',
  role_title text NOT NULL DEFAULT '',
  session_topic text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_cohort_people_lookup ON ii.cohort_people (cohort_id, published, display_order);

CREATE TABLE IF NOT EXISTS ii.cohort_organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  organisation_id uuid NOT NULL REFERENCES ii.organisations (id) ON DELETE CASCADE,
  category ii.cohort_org_category NOT NULL DEFAULT 'partner',
  role_title text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_cohort_orgs_lookup ON ii.cohort_organisations (cohort_id, published, display_order);

CREATE TABLE IF NOT EXISTS ii.site_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  featured_cohort_id uuid REFERENCES ii.cohorts (id) ON DELETE SET NULL,
  hero_headline text NOT NULL DEFAULT 'Learn. Build. Innovate.',
  hero_subheadline text NOT NULL DEFAULT 'Organised by Aurelith — a practical learning and innovation platform connecting curious minds with cohorts, builders, and community opportunities.',
  about_short_text text NOT NULL DEFAULT 'IDEATE & INNOVATE (I&I) helps students, beginners, and aspiring creators explore ideas, acquire practical skills, and build meaningful solutions.',
  support_email text NOT NULL DEFAULT '',
  support_whatsapp text NOT NULL DEFAULT '',
  aurelith_website_url text NOT NULL DEFAULT '',
  aurelith_social_links jsonb NOT NULL DEFAULT '[]'::jsonb,
  aurelian_community_url text NOT NULL DEFAULT '',
  default_minimum_contribution_kobo integer,
  default_currency text NOT NULL DEFAULT 'NGN',
  updated_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ii.site_faqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question text NOT NULL,
  answer text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_site_faqs_published_order ON ii.site_faqs (is_published, display_order);

-- Row Level Security across all Phase 2 `ii.*` tables
ALTER TABLE ii.cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.cohort_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.cohort_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.cohort_faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.people ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.cohort_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.cohort_organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.site_faqs ENABLE ROW LEVEL SECURITY;

-- Public read access ONLY for published / non-draft records
DROP POLICY IF EXISTS ii_public_read_cohorts ON ii.cohorts;
CREATE POLICY ii_public_read_cohorts ON ii.cohorts
  FOR SELECT TO anon, authenticated
  USING (status <> 'draft' AND published_at IS NOT NULL);

DROP POLICY IF EXISTS ii_public_read_cohort_configs ON ii.cohort_configurations;
CREATE POLICY ii_public_read_cohort_configs ON ii.cohort_configurations
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM ii.cohorts c
      WHERE c.id = cohort_id AND c.status <> 'draft' AND c.published_at IS NOT NULL
    )
  );

DROP POLICY IF EXISTS ii_public_read_announcements ON ii.cohort_announcements;
CREATE POLICY ii_public_read_announcements ON ii.cohort_announcements
  FOR SELECT TO anon, authenticated
  USING (
    is_published = true
    AND EXISTS (
      SELECT 1 FROM ii.cohorts c
      WHERE c.id = cohort_id AND c.status <> 'draft' AND c.published_at IS NOT NULL
    )
  );

DROP POLICY IF EXISTS ii_public_read_cohort_faqs ON ii.cohort_faqs;
CREATE POLICY ii_public_read_cohort_faqs ON ii.cohort_faqs
  FOR SELECT TO anon, authenticated
  USING (
    is_published = true
    AND (
      cohort_id IS NULL
      OR EXISTS (
        SELECT 1 FROM ii.cohorts c
        WHERE c.id = cohort_id AND c.status <> 'draft' AND c.published_at IS NOT NULL
      )
    )
  );

DROP POLICY IF EXISTS ii_public_read_people ON ii.people;
CREATE POLICY ii_public_read_people ON ii.people
  FOR SELECT TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS ii_public_read_organisations ON ii.organisations;
CREATE POLICY ii_public_read_organisations ON ii.organisations
  FOR SELECT TO anon, authenticated
  USING (profile_status = 'published');

DROP POLICY IF EXISTS ii_public_read_cohort_people ON ii.cohort_people;
CREATE POLICY ii_public_read_cohort_people ON ii.cohort_people
  FOR SELECT TO anon, authenticated
  USING (
    published = true
    AND EXISTS (
      SELECT 1 FROM ii.cohorts c
      WHERE c.id = cohort_id AND c.status <> 'draft' AND c.published_at IS NOT NULL
    )
    AND EXISTS (
      SELECT 1 FROM ii.people p
      WHERE p.id = person_id AND p.is_published = true
    )
  );

DROP POLICY IF EXISTS ii_public_read_cohort_orgs ON ii.cohort_organisations;
CREATE POLICY ii_public_read_cohort_orgs ON ii.cohort_organisations
  FOR SELECT TO anon, authenticated
  USING (
    published = true
    AND EXISTS (
      SELECT 1 FROM ii.cohorts c
      WHERE c.id = cohort_id AND c.status <> 'draft' AND c.published_at IS NOT NULL
    )
    AND EXISTS (
      SELECT 1 FROM ii.organisations o
      WHERE o.id = organisation_id AND o.profile_status = 'published'
    )
  );

DROP POLICY IF EXISTS ii_public_read_site_settings ON ii.site_settings;
CREATE POLICY ii_public_read_site_settings ON ii.site_settings
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS ii_public_read_site_faqs ON ii.site_faqs;
CREATE POLICY ii_public_read_site_faqs ON ii.site_faqs
  FOR SELECT TO anon, authenticated
  USING (is_published = true);

-- Permission-scoped authenticated administrator policies
DROP POLICY IF EXISTS ii_admin_manage_cohorts ON ii.cohorts;
CREATE POLICY ii_admin_manage_cohorts ON ii.cohorts
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('cohorts.read'))
  WITH CHECK (
    ii.current_admin_has_permission('cohorts.create')
    OR ii.current_admin_has_permission('cohorts.update')
    OR ii.current_admin_has_permission('cohorts.publish')
  );

DROP POLICY IF EXISTS ii_admin_manage_cohort_configs ON ii.cohort_configurations;
CREATE POLICY ii_admin_manage_cohort_configs ON ii.cohort_configurations
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('cohorts.read'))
  WITH CHECK (
    ii.current_admin_has_permission('cohorts.update')
    OR ii.current_admin_has_permission('cohorts.publish')
  );

DROP POLICY IF EXISTS ii_admin_manage_announcements ON ii.cohort_announcements;
CREATE POLICY ii_admin_manage_announcements ON ii.cohort_announcements
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('cohorts.read'))
  WITH CHECK (ii.current_admin_has_permission('cohorts.update'));

DROP POLICY IF EXISTS ii_admin_manage_cohort_faqs ON ii.cohort_faqs;
CREATE POLICY ii_admin_manage_cohort_faqs ON ii.cohort_faqs
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('cohorts.read'))
  WITH CHECK (ii.current_admin_has_permission('cohorts.update'));

DROP POLICY IF EXISTS ii_admin_manage_people ON ii.people;
CREATE POLICY ii_admin_manage_people ON ii.people
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('people.manage'))
  WITH CHECK (ii.current_admin_has_permission('people.manage'));

DROP POLICY IF EXISTS ii_admin_manage_cohort_people ON ii.cohort_people;
CREATE POLICY ii_admin_manage_cohort_people ON ii.cohort_people
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('people.manage') OR ii.current_admin_has_permission('cohorts.read'))
  WITH CHECK (ii.current_admin_has_permission('people.manage'));

DROP POLICY IF EXISTS ii_admin_manage_organisations ON ii.organisations;
CREATE POLICY ii_admin_manage_organisations ON ii.organisations
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('partnerships.read') OR ii.current_admin_has_permission('people.manage'))
  WITH CHECK (ii.current_admin_has_permission('partnerships.publish') OR ii.current_admin_has_permission('people.manage'));

DROP POLICY IF EXISTS ii_admin_manage_cohort_orgs ON ii.cohort_organisations;
CREATE POLICY ii_admin_manage_cohort_orgs ON ii.cohort_organisations
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('partnerships.read') OR ii.current_admin_has_permission('people.manage'))
  WITH CHECK (ii.current_admin_has_permission('partnerships.publish') OR ii.current_admin_has_permission('people.manage'));

DROP POLICY IF EXISTS ii_admin_manage_site_settings ON ii.site_settings;
CREATE POLICY ii_admin_manage_site_settings ON ii.site_settings
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('content.manage') OR ii.current_admin_has_permission('settings.manage'))
  WITH CHECK (ii.current_admin_has_permission('content.manage') OR ii.current_admin_has_permission('settings.manage'));

DROP POLICY IF EXISTS ii_admin_manage_site_faqs ON ii.site_faqs;
CREATE POLICY ii_admin_manage_site_faqs ON ii.site_faqs
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('content.manage'))
  WITH CHECK (ii.current_admin_has_permission('content.manage'));
