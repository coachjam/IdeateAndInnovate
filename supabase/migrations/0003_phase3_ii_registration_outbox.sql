-- Phase 3: Configurable Cohort Registration Forms, Participants, Registrations, Answers & Outbox Events
-- Strictly isolated inside `ii` schema with Row-Level Security on every table.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'registration_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.registration_status AS ENUM ('pending', 'accepted', 'rejected', 'withdrawn', 'waitlisted');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'form_field_type' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.form_field_type AS ENUM ('text', 'textarea', 'email', 'phone', 'select', 'multiselect', 'checkbox', 'url', 'country');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'form_version_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.form_version_status AS ENUM ('draft', 'published', 'archived');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'outbox_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.outbox_status AS ENUM ('pending', 'processing', 'completed', 'failed', 'dead_letter');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS ii.participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  normalized_name text NOT NULL,
  email text NOT NULL,
  normalized_email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  normalized_phone text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ii_participants_normalized_email ON ii.participants (normalized_email);
CREATE INDEX IF NOT EXISTS idx_ii_participants_normalized_name ON ii.participants (normalized_name);

CREATE TABLE IF NOT EXISTS ii.registration_form_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  status ii.form_version_status NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  created_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ii_form_versions_cohort_version ON ii.registration_form_versions (cohort_id, version_number);
CREATE INDEX IF NOT EXISTS idx_ii_form_versions_cohort_status ON ii.registration_form_versions (cohort_id, status);

CREATE TABLE IF NOT EXISTS ii.registration_form_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_version_id uuid NOT NULL REFERENCES ii.registration_form_versions (id) ON DELETE CASCADE,
  field_key text NOT NULL,
  label text NOT NULL,
  field_type ii.form_field_type NOT NULL DEFAULT 'text',
  placeholder text NOT NULL DEFAULT '',
  help_text text NOT NULL DEFAULT '',
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_required boolean NOT NULL DEFAULT false,
  validation_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  display_order integer NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ii_form_fields_version_key ON ii.registration_form_fields (form_version_id, field_key);
CREATE INDEX IF NOT EXISTS idx_ii_form_fields_version_order ON ii.registration_form_fields (form_version_id, display_order);

CREATE TABLE IF NOT EXISTS ii.registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES ii.participants (id) ON DELETE CASCADE,
  form_version_id uuid NOT NULL REFERENCES ii.registration_form_versions (id) ON DELETE RESTRICT,
  registration_reference text NOT NULL UNIQUE,
  status ii.registration_status NOT NULL DEFAULT 'pending',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  review_note text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'web',
  consent_version text NOT NULL DEFAULT '2026-01',
  consent_accepted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ii_registrations_active_cohort_participant
  ON ii.registrations (cohort_id, participant_id)
  WHERE status IN ('pending', 'accepted', 'waitlisted');

CREATE INDEX IF NOT EXISTS idx_ii_registrations_cohort_status ON ii.registrations (cohort_id, status, submitted_at);
CREATE INDEX IF NOT EXISTS idx_ii_registrations_participant ON ii.registrations (participant_id);
CREATE INDEX IF NOT EXISTS idx_ii_registrations_form_version ON ii.registrations (form_version_id);

CREATE TABLE IF NOT EXISTS ii.registration_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id uuid NOT NULL REFERENCES ii.registrations (id) ON DELETE CASCADE,
  form_version_id uuid NOT NULL REFERENCES ii.registration_form_versions (id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  value_text text,
  value_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ii_reg_answers_reg_field ON ii.registration_answers (registration_id, field_key);
CREATE INDEX IF NOT EXISTS idx_ii_reg_answers_registration ON ii.registration_answers (registration_id);

CREATE TABLE IF NOT EXISTS ii.outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  payload_version integer NOT NULL DEFAULT 1,
  payload jsonb NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  status ii.outbox_status NOT NULL DEFAULT 'pending',
  attempt_count integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  claimed_by text,
  claimed_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_ii_outbox_pending ON ii.outbox_events (status, next_attempt_at);

-- Row Level Security across all Phase 3 `ii.*` tables
ALTER TABLE ii.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.registration_form_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.registration_form_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.registration_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.outbox_events ENABLE ROW LEVEL SECURITY;

-- Public read access ONLY for published form schemas of non-draft cohorts
DROP POLICY IF EXISTS ii_public_read_published_form_versions ON ii.registration_form_versions;
CREATE POLICY ii_public_read_published_form_versions ON ii.registration_form_versions
  FOR SELECT TO anon, authenticated
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1 FROM ii.cohorts c
      WHERE c.id = cohort_id AND c.status <> 'draft' AND c.published_at IS NOT NULL
    )
  );

DROP POLICY IF EXISTS ii_public_read_published_form_fields ON ii.registration_form_fields;
CREATE POLICY ii_public_read_published_form_fields ON ii.registration_form_fields
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM ii.registration_form_versions fv
      JOIN ii.cohorts c ON c.id = fv.cohort_id
      WHERE fv.id = form_version_id
        AND fv.status = 'published'
        AND c.status <> 'draft'
        AND c.published_at IS NOT NULL
    )
  );

-- Note: `anon` has NO SELECT/INSERT/UPDATE/DELETE policies on PII tables (`participants`,
-- `registrations`, `registration_answers`) or `outbox_events`. Public registration writes
-- execute strictly on the server via rate-limited API handlers.

-- Permission-scoped administrator RLS policies
DROP POLICY IF EXISTS ii_admin_manage_form_versions ON ii.registration_form_versions;
CREATE POLICY ii_admin_manage_form_versions ON ii.registration_form_versions
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('cohorts.read'))
  WITH CHECK (ii.current_admin_has_permission('cohorts.update') OR ii.current_admin_has_permission('cohorts.publish'));

DROP POLICY IF EXISTS ii_admin_manage_form_fields ON ii.registration_form_fields;
CREATE POLICY ii_admin_manage_form_fields ON ii.registration_form_fields
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('cohorts.read'))
  WITH CHECK (ii.current_admin_has_permission('cohorts.update') OR ii.current_admin_has_permission('cohorts.publish'));

DROP POLICY IF EXISTS ii_admin_read_participants ON ii.participants;
CREATE POLICY ii_admin_read_participants ON ii.participants
  FOR SELECT TO authenticated
  USING (ii.current_admin_has_permission('registrations.read'));

DROP POLICY IF EXISTS ii_admin_manage_registrations ON ii.registrations;
CREATE POLICY ii_admin_manage_registrations ON ii.registrations
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('registrations.read'))
  WITH CHECK (ii.current_admin_has_permission('registrations.review'));

DROP POLICY IF EXISTS ii_admin_read_registration_answers ON ii.registration_answers;
CREATE POLICY ii_admin_read_registration_answers ON ii.registration_answers
  FOR SELECT TO authenticated
  USING (ii.current_admin_has_permission('registrations.read'));

DROP POLICY IF EXISTS ii_admin_read_outbox_events ON ii.outbox_events;
CREATE POLICY ii_admin_read_outbox_events ON ii.outbox_events
  FOR SELECT TO authenticated
  USING (ii.current_admin_has_permission('communications.send') OR ii.current_admin_has_permission('audit.read'));

-- Seed initial published v1 registration form for Ideate & Innovate 1.0 (`slug = '1.0'`)
INSERT INTO ii.registration_form_versions (id, cohort_id, version_number, status, published_at)
SELECT
  'f3000000-0000-4000-8000-000000000001'::uuid,
  c.id,
  1,
  'published',
  now()
FROM ii.cohorts c
WHERE c.slug = '1.0'
  AND NOT EXISTS (
    SELECT 1 FROM ii.registration_form_versions fv WHERE fv.cohort_id = c.id
  );

INSERT INTO ii.registration_form_fields (form_version_id, field_key, label, field_type, placeholder, help_text, options, is_required, validation_rules, display_order)
SELECT
  fv.id,
  seed.field_key,
  seed.label,
  seed.field_type::ii.form_field_type,
  seed.placeholder,
  seed.help_text,
  seed.options::jsonb,
  seed.is_required,
  seed.validation_rules::jsonb,
  seed.display_order
FROM ii.registration_form_versions fv
CROSS JOIN (
  VALUES
    ('full_name', 'Full Name', 'text', 'e.g. Ada Lovelace', 'Name shown on cohort attendance and certificates.', '[]', true, '{"minLength":2,"maxLength":160}', 1),
    ('email', 'Email Address', 'email', 'you@example.com', 'Used for cohort updates, acceptance confirmation, and certificates.', '[]', true, '{"maxLength":254}', 2),
    ('phone', 'WhatsApp / Phone Number', 'phone', '+234 801 234 5678', 'Include country code for official cohort updates.', '[]', true, '{"minLength":7,"maxLength":32}', 3),
    ('location', 'Country / City', 'country', 'Select your country', 'Helps us tailor session timing and community connections.', '["Nigeria","Ghana","Kenya","South Africa","United Kingdom","United States","Canada","Other"]', true, '{}', 4),
    ('school_or_organisation', 'School, University or Organisation', 'text', 'e.g. University of Lagos', 'Optional for independent learners.', '[]', false, '{"maxLength":180}', 5),
    ('experience_level', 'Current Track / Experience Level', 'select', 'Choose your current level', 'Helps speakers pitch practical labs accurately.', '["Secondary School Student","University / Polytechnic Student","Beginner / Career Explorer","Aspiring Builder / Creator","Working Professional"]', true, '{}', 6),
    ('learning_goals', 'What do you hope to explore or build?', 'textarea', 'Share what sparked your interest in this cohort...', 'Two or three sentences is plenty.', '[]', false, '{"maxLength":1000}', 7)
) AS seed(field_key, label, field_type, placeholder, help_text, options, is_required, validation_rules, display_order)
WHERE fv.id = 'f3000000-0000-4000-8000-000000000001'::uuid
ON CONFLICT (form_version_id, field_key) DO NOTHING;
