-- Phase 6: Certificate Studio, Issuance, Retrieval & Verification
-- Strictly isolated inside `ii` schema with Row-Level Security on every table.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'certificate_template_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.certificate_template_status AS ENUM ('draft', 'published', 'archived');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'certificate_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.certificate_status AS ENUM ('issued', 'revoked', 'superseded');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'certificate_job_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.certificate_job_status AS ENUM ('queued', 'processing', 'completed', 'failed');
  END IF;
END
$$;

-- 1. Certificate Templates (Artwork versions and placement configurations)
CREATE TABLE IF NOT EXISTS ii.certificate_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  version_number integer NOT NULL DEFAULT 1,
  name text NOT NULL,
  template_asset_id uuid NOT NULL REFERENCES ii.media_assets (id) ON DELETE RESTRICT,
  render_configuration jsonb NOT NULL,
  status ii.certificate_template_status NOT NULL DEFAULT 'draft',
  is_active boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_cert_templates_cohort
  ON ii.certificate_templates (cohort_id, is_active, status);

-- 2. Certificate Eligibility Snapshots (Immutable attendance eligibility audits)
CREATE TABLE IF NOT EXISTS ii.certificate_eligibility_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  registration_id uuid NOT NULL REFERENCES ii.registrations (id) ON DELETE CASCADE,
  attended_sessions_count integer NOT NULL DEFAULT 0,
  total_applicable_sessions integer NOT NULL DEFAULT 0,
  attendance_rate numeric(6, 2) NOT NULL DEFAULT 0.00,
  is_eligible boolean NOT NULL DEFAULT false,
  policy_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  evaluated_at timestamptz NOT NULL DEFAULT now(),
  evaluated_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_ii_cert_eligibility_lookup
  ON ii.certificate_eligibility_snapshots (cohort_id, registration_id, evaluated_at);

-- 3. Certificates Catalog (Auditable, high-entropy Certificate records)
CREATE TABLE IF NOT EXISTS ii.certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  registration_id uuid NOT NULL REFERENCES ii.registrations (id) ON DELETE CASCADE,
  certificate_template_id uuid NOT NULL REFERENCES ii.certificate_templates (id) ON DELETE RESTRICT,
  eligibility_snapshot_id uuid REFERENCES ii.certificate_eligibility_snapshots (id) ON DELETE SET NULL,
  certificate_id text NOT NULL UNIQUE,
  certificate_id_suffix text NOT NULL,
  holder_name_snapshot text NOT NULL,
  normalized_holder_name text NOT NULL,
  attendance_rate_snapshot numeric(6, 2),
  eligibility_policy_snapshot jsonb,
  status ii.certificate_status NOT NULL DEFAULT 'issued',
  superseded_by_id uuid REFERENCES ii.certificates (id) ON DELETE SET NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  issued_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  revocation_reason text,
  asset_public_id text,
  media_asset_id uuid REFERENCES ii.media_assets (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_certificates_lookup
  ON ii.certificates (cohort_id, status, normalized_holder_name);

CREATE INDEX IF NOT EXISTS idx_ii_certificates_suffix
  ON ii.certificates (cohort_id, certificate_id_suffix);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ii_certificates_active
  ON ii.certificates (cohort_id, registration_id)
  WHERE status = 'issued';

-- 4. Certificate Issuance Jobs (Retry-safe, idempotent issuance queue)
CREATE TABLE IF NOT EXISTS ii.certificate_issuance_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  registration_id uuid NOT NULL REFERENCES ii.registrations (id) ON DELETE CASCADE,
  certificate_id_fk uuid REFERENCES ii.certificates (id) ON DELETE SET NULL,
  status ii.certificate_job_status NOT NULL DEFAULT 'queued',
  attempt_count integer NOT NULL DEFAULT 0,
  last_error text,
  idempotency_key text NOT NULL UNIQUE,
  triggered_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_ii_cert_jobs_status
  ON ii.certificate_issuance_jobs (cohort_id, status, created_at);

-- Row Level Security across all Phase 6 `ii.*` tables
ALTER TABLE ii.certificate_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.certificate_eligibility_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.certificate_issuance_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ii_public_read_certificate_templates ON ii.certificate_templates;
CREATE POLICY ii_public_read_certificate_templates ON ii.certificate_templates
  FOR SELECT TO anon, authenticated
  USING (
    status = 'published'
    AND is_active = true
    AND EXISTS (
      SELECT 1 FROM ii.cohorts c
      WHERE c.id = cohort_id AND c.status <> 'draft'
    )
  );

DROP POLICY IF EXISTS ii_admin_read_certificates ON ii.certificates;
CREATE POLICY ii_admin_read_certificates ON ii.certificates
  FOR SELECT TO authenticated
  USING (ii.current_admin_has_permission('certificates.read'));

DROP POLICY IF EXISTS ii_admin_issue_certificates ON ii.certificates;
CREATE POLICY ii_admin_issue_certificates ON ii.certificates
  FOR INSERT TO authenticated
  WITH CHECK (ii.current_admin_has_permission('certificates.issue'));

DROP POLICY IF EXISTS ii_admin_update_certificates ON ii.certificates;
CREATE POLICY ii_admin_update_certificates ON ii.certificates
  FOR UPDATE TO authenticated
  USING (
    ii.current_admin_has_permission('certificates.issue')
    OR ii.current_admin_has_permission('certificates.revoke')
  )
  WITH CHECK (
    ii.current_admin_has_permission('certificates.issue')
    OR ii.current_admin_has_permission('certificates.revoke')
  );

DROP POLICY IF EXISTS ii_admin_read_cert_templates ON ii.certificate_templates;
CREATE POLICY ii_admin_read_cert_templates ON ii.certificate_templates
  FOR SELECT TO authenticated
  USING (ii.current_admin_has_permission('certificates.read'));

DROP POLICY IF EXISTS ii_admin_manage_cert_templates ON ii.certificate_templates;
CREATE POLICY ii_admin_manage_cert_templates ON ii.certificate_templates
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('certificates.issue'))
  WITH CHECK (ii.current_admin_has_permission('certificates.issue'));

DROP POLICY IF EXISTS ii_admin_read_cert_eligibility ON ii.certificate_eligibility_snapshots;
CREATE POLICY ii_admin_read_cert_eligibility ON ii.certificate_eligibility_snapshots
  FOR SELECT TO authenticated
  USING (ii.current_admin_has_permission('certificates.read'));

DROP POLICY IF EXISTS ii_admin_manage_cert_eligibility ON ii.certificate_eligibility_snapshots;
CREATE POLICY ii_admin_manage_cert_eligibility ON ii.certificate_eligibility_snapshots
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('certificates.issue'))
  WITH CHECK (ii.current_admin_has_permission('certificates.issue'));

DROP POLICY IF EXISTS ii_admin_manage_cert_jobs ON ii.certificate_issuance_jobs;
CREATE POLICY ii_admin_manage_cert_jobs ON ii.certificate_issuance_jobs
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('certificates.issue'))
  WITH CHECK (ii.current_admin_has_permission('certificates.issue'));
