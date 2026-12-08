-- Phase 4: Self-Service Attendance Sessions, Attendance Records & Email OTP Verification Challenges
-- Strictly isolated inside `ii` schema with Row-Level Security on every table.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'attendance_session_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.attendance_session_status AS ENUM ('scheduled', 'open', 'closed', 'cancelled');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'attendance_status' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.attendance_status AS ENUM ('present', 'late', 'excused');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'attendance_verification' AND n.nspname = 'ii') THEN
    CREATE TYPE ii.attendance_verification AS ENUM ('email_otp', 'admin_override');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS ii.attendance_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  name text NOT NULL,
  session_date date NOT NULL,
  opens_at timestamptz NOT NULL,
  closes_at timestamptz NOT NULL,
  late_cutoff_at timestamptz,
  status ii.attendance_session_status NOT NULL DEFAULT 'scheduled',
  is_applicable boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_attendance_sessions_lookup
  ON ii.attendance_sessions (cohort_id, opens_at, closes_at, status);

CREATE TABLE IF NOT EXISTS ii.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES ii.attendance_sessions (id) ON DELETE CASCADE,
  registration_id uuid NOT NULL REFERENCES ii.registrations (id) ON DELETE CASCADE,
  marked_at timestamptz NOT NULL DEFAULT now(),
  attendance_status ii.attendance_status NOT NULL DEFAULT 'present',
  verification_method ii.attendance_verification NOT NULL DEFAULT 'email_otp',
  override_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  override_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ii_attendance_records_session_reg
  ON ii.attendance_records (session_id, registration_id);

CREATE INDEX IF NOT EXISTS idx_ii_attendance_records_cohort_reg
  ON ii.attendance_records (cohort_id, registration_id);

CREATE TABLE IF NOT EXISTS ii.attendance_verification_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES ii.cohorts (id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES ii.attendance_sessions (id) ON DELETE CASCADE,
  registration_id uuid NOT NULL REFERENCES ii.registrations (id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempt_count integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  resend_count integer NOT NULL DEFAULT 0,
  used_at timestamptz,
  request_ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_attendance_challenges_lookup
  ON ii.attendance_verification_challenges (registration_id, session_id, expires_at);

-- Row Level Security across all Phase 4 `ii.*` tables
ALTER TABLE ii.attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.attendance_verification_challenges ENABLE ROW LEVEL SECURITY;

-- Public read access ONLY for non-cancelled sessions of published cohorts
DROP POLICY IF EXISTS ii_public_read_attendance_sessions ON ii.attendance_sessions;
CREATE POLICY ii_public_read_attendance_sessions ON ii.attendance_sessions
  FOR SELECT TO anon, authenticated
  USING (
    status <> 'cancelled'
    AND EXISTS (
      SELECT 1 FROM ii.cohorts c
      WHERE c.id = cohort_id AND c.status <> 'draft' AND c.published_at IS NOT NULL
    )
  );

-- Note: `anon` has NO direct SELECT/INSERT/UPDATE/DELETE policies on
-- `ii.attendance_records` or `ii.attendance_verification_challenges`.
-- Public check-ins and OTP verifications execute strictly on the server
-- through rate-limited API handlers.

-- Permission-scoped administrator RLS policies
DROP POLICY IF EXISTS ii_admin_manage_attendance_sessions ON ii.attendance_sessions;
CREATE POLICY ii_admin_manage_attendance_sessions ON ii.attendance_sessions
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('attendance.read'))
  WITH CHECK (ii.current_admin_has_permission('attendance.manage'));

DROP POLICY IF EXISTS ii_admin_manage_attendance_records ON ii.attendance_records;
CREATE POLICY ii_admin_manage_attendance_records ON ii.attendance_records
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('attendance.read'))
  WITH CHECK (ii.current_admin_has_permission('attendance.override'));

DROP POLICY IF EXISTS ii_admin_read_attendance_challenges ON ii.attendance_verification_challenges;
CREATE POLICY ii_admin_read_attendance_challenges ON ii.attendance_verification_challenges
  FOR SELECT TO authenticated
  USING (ii.current_admin_has_permission('attendance.read'));
