-- Phase 1: IDEATE & INNOVATE (I&I) Shared-DB Isolation, RBAC, Audit & RLS Baseline
-- Strictly isolated inside PostgreSQL schema `ii` so legacy `public.*` and sibling Aurelith schemas remain untouched.

CREATE SCHEMA IF NOT EXISTS ii;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'admin_status' AND n.nspname = 'ii'
  ) THEN
    CREATE TYPE ii.admin_status AS ENUM ('invited', 'active', 'suspended');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS ii.admin_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE,
  legacy_user_id integer UNIQUE,
  email text NOT NULL,
  normalized_email text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT '',
  status ii.admin_status NOT NULL DEFAULT 'active',
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid
);

CREATE INDEX IF NOT EXISTS idx_ii_admin_profiles_status ON ii.admin_profiles (status);
CREATE INDEX IF NOT EXISTS idx_ii_admin_profiles_legacy_user_id ON ii.admin_profiles (legacy_user_id);

CREATE TABLE IF NOT EXISTS ii.admin_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_system boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ii.admin_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  module text NOT NULL,
  description text NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_ii_admin_permissions_module ON ii.admin_permissions (module);

CREATE TABLE IF NOT EXISTS ii.admin_role_permissions (
  role_id uuid NOT NULL REFERENCES ii.admin_roles (id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES ii.admin_permissions (id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS ii.admin_user_roles (
  admin_profile_id uuid NOT NULL REFERENCES ii.admin_profiles (id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES ii.admin_roles (id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (admin_profile_id, role_id)
);

CREATE TABLE IF NOT EXISTS ii.admin_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  normalized_email text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  role_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_by uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_admin_invitations_normalized_email ON ii.admin_invitations (normalized_email);
CREATE INDEX IF NOT EXISTS idx_ii_admin_invitations_expires_at ON ii.admin_invitations (expires_at);

CREATE TABLE IF NOT EXISTS ii.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_admin_id uuid REFERENCES ii.admin_profiles (id) ON DELETE SET NULL,
  actor_email_snapshot text NOT NULL DEFAULT 'system',
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  correlation_id text NOT NULL,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ii_audit_logs_created_at ON ii.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ii_audit_logs_action ON ii.audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_ii_audit_logs_entity ON ii.audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_ii_audit_logs_correlation_id ON ii.audit_logs (correlation_id);

-- Security-definer helper for Supabase RLS inside schema `ii`
CREATE OR REPLACE FUNCTION ii.current_admin_has_permission(perm text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ii, pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM ii.admin_profiles p
    JOIN ii.admin_user_roles ur ON ur.admin_profile_id = p.id
    JOIN ii.admin_role_permissions rp ON rp.role_id = ur.role_id
    JOIN ii.admin_permissions perm_row ON perm_row.id = rp.permission_id
    WHERE p.auth_user_id = auth.uid()
      AND p.status = 'active'
      AND perm_row.key = perm
  );
$$;

REVOKE ALL ON FUNCTION ii.current_admin_has_permission(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ii.current_admin_has_permission(text) TO authenticated;

-- Enable Row Level Security on every Phase 1 `ii.*` table
ALTER TABLE ii.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.admin_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.admin_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.admin_user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.admin_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.audit_logs ENABLE ROW LEVEL SECURITY;

-- Deny all direct `anon` access explicitly
DROP POLICY IF EXISTS ii_deny_anon_admin_profiles ON ii.admin_profiles;
CREATE POLICY ii_deny_anon_admin_profiles ON ii.admin_profiles FOR ALL TO anon USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS ii_deny_anon_admin_roles ON ii.admin_roles;
CREATE POLICY ii_deny_anon_admin_roles ON ii.admin_roles FOR ALL TO anon USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS ii_deny_anon_admin_permissions ON ii.admin_permissions;
CREATE POLICY ii_deny_anon_admin_permissions ON ii.admin_permissions FOR ALL TO anon USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS ii_deny_anon_admin_role_permissions ON ii.admin_role_permissions;
CREATE POLICY ii_deny_anon_admin_role_permissions ON ii.admin_role_permissions FOR ALL TO anon USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS ii_deny_anon_admin_user_roles ON ii.admin_user_roles;
CREATE POLICY ii_deny_anon_admin_user_roles ON ii.admin_user_roles FOR ALL TO anon USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS ii_deny_anon_admin_invitations ON ii.admin_invitations;
CREATE POLICY ii_deny_anon_admin_invitations ON ii.admin_invitations FOR ALL TO anon USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS ii_deny_anon_audit_logs ON ii.audit_logs;
CREATE POLICY ii_deny_anon_audit_logs ON ii.audit_logs FOR ALL TO anon USING (false) WITH CHECK (false);

-- Authenticated admin policies scoped via ii.current_admin_has_permission()
DROP POLICY IF EXISTS ii_auth_select_own_or_managed_profiles ON ii.admin_profiles;
CREATE POLICY ii_auth_select_own_or_managed_profiles ON ii.admin_profiles
  FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid() OR ii.current_admin_has_permission('admins.manage'));

DROP POLICY IF EXISTS ii_auth_manage_profiles ON ii.admin_profiles;
CREATE POLICY ii_auth_manage_profiles ON ii.admin_profiles
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('admins.manage'))
  WITH CHECK (ii.current_admin_has_permission('admins.manage'));

DROP POLICY IF EXISTS ii_auth_read_roles ON ii.admin_roles;
CREATE POLICY ii_auth_read_roles ON ii.admin_roles
  FOR SELECT TO authenticated
  USING (
    ii.current_admin_has_permission('admins.manage')
    OR EXISTS (
      SELECT 1 FROM ii.admin_profiles p
      WHERE p.auth_user_id = auth.uid() AND p.status = 'active'
    )
  );

DROP POLICY IF EXISTS ii_auth_read_permissions ON ii.admin_permissions;
CREATE POLICY ii_auth_read_permissions ON ii.admin_permissions
  FOR SELECT TO authenticated
  USING (
    ii.current_admin_has_permission('admins.manage')
    OR EXISTS (
      SELECT 1 FROM ii.admin_profiles p
      WHERE p.auth_user_id = auth.uid() AND p.status = 'active'
    )
  );

DROP POLICY IF EXISTS ii_auth_read_role_permissions ON ii.admin_role_permissions;
CREATE POLICY ii_auth_read_role_permissions ON ii.admin_role_permissions
  FOR SELECT TO authenticated
  USING (
    ii.current_admin_has_permission('admins.manage')
    OR EXISTS (
      SELECT 1 FROM ii.admin_profiles p
      WHERE p.auth_user_id = auth.uid() AND p.status = 'active'
    )
  );

DROP POLICY IF EXISTS ii_auth_read_own_or_manage_user_roles ON ii.admin_user_roles;
CREATE POLICY ii_auth_read_own_or_manage_user_roles ON ii.admin_user_roles
  FOR SELECT TO authenticated
  USING (
    ii.current_admin_has_permission('admins.manage')
    OR EXISTS (
      SELECT 1 FROM ii.admin_profiles p
      WHERE p.id = admin_profile_id AND p.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS ii_auth_write_user_roles ON ii.admin_user_roles;
CREATE POLICY ii_auth_write_user_roles ON ii.admin_user_roles
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('admins.manage'))
  WITH CHECK (ii.current_admin_has_permission('admins.manage'));

DROP POLICY IF EXISTS ii_auth_manage_invitations ON ii.admin_invitations;
CREATE POLICY ii_auth_manage_invitations ON ii.admin_invitations
  FOR ALL TO authenticated
  USING (ii.current_admin_has_permission('admins.manage'))
  WITH CHECK (ii.current_admin_has_permission('admins.manage'));

-- Audit logs are strictly append-only (SELECT gated by audit.read; INSERT by active admins/service role; no UPDATE/DELETE policies)
DROP POLICY IF EXISTS ii_auth_select_audit_logs ON ii.audit_logs;
CREATE POLICY ii_auth_select_audit_logs ON ii.audit_logs
  FOR SELECT TO authenticated
  USING (ii.current_admin_has_permission('audit.read'));

DROP POLICY IF EXISTS ii_auth_insert_audit_logs ON ii.audit_logs;
CREATE POLICY ii_auth_insert_audit_logs ON ii.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM ii.admin_profiles p
      WHERE p.auth_user_id = auth.uid() AND p.status = 'active'
    )
  );

-- Seed canonical permissions
INSERT INTO ii.admin_permissions (key, module, description) VALUES
  ('cohorts.read', 'cohorts', 'View cohorts and operational overview'),
  ('cohorts.create', 'cohorts', 'Create new cohorts'),
  ('cohorts.update', 'cohorts', 'Edit cohort configuration and details'),
  ('cohorts.publish', 'cohorts', 'Publish, archive, or update cohort lifecycle status'),
  ('registrations.read', 'registrations', 'View registration queues and participant profiles'),
  ('registrations.export', 'registrations', 'Export participant registration datasets'),
  ('registrations.review', 'registrations', 'Approve or reject participant registrations'),
  ('attendance.read', 'attendance', 'View cohort attendance logs and metrics'),
  ('attendance.manage', 'attendance', 'Manage session check-ins and attendance codes'),
  ('attendance.override', 'attendance', 'Override attendance status manually'),
  ('dp.manage', 'dp', 'Configure cohort DP generator frames and assets'),
  ('certificates.read', 'certificates', 'View issued certificates and verification records'),
  ('certificates.issue', 'certificates', 'Issue participant certificates'),
  ('certificates.revoke', 'certificates', 'Revoke issued participant certificates'),
  ('partnerships.read', 'partnerships', 'View partnership inquiries and sponsors'),
  ('partnerships.review', 'partnerships', 'Review and approve partnership inquiries'),
  ('partnerships.publish', 'partnerships', 'Publish approved partners and showcase cards'),
  ('partnerships.refund', 'partnerships', 'Issue partnership payment refunds'),
  ('gallery.manage', 'gallery', 'Curate and manage cohort gallery assets'),
  ('people.manage', 'people', 'Manage speakers, mentors, and team profiles'),
  ('communications.send', 'communications', 'Configure email settings and send communications'),
  ('content.manage', 'content', 'Manage public site settings and partner/community links'),
  ('settings.manage', 'settings', 'Manage global platform configuration'),
  ('admins.manage', 'admins', 'Manage administrator profiles, roles, and invitations'),
  ('audit.read', 'audit', 'Inspect append-only platform audit records')
ON CONFLICT (key) DO UPDATE SET
  module = EXCLUDED.module,
  description = EXCLUDED.description;

-- Seed canonical baseline roles
INSERT INTO ii.admin_roles (key, name, description, is_system) VALUES
  ('super_admin', 'Super Administrator', 'Full administrative control across all I&I modules, RBAC, and audit logs.', true),
  ('cohort_manager', 'Cohort Manager', 'Create, update, publish cohorts and manage cohort speakers and DP frames.', true),
  ('registration_manager', 'Registration Manager', 'Review, accept/reject, and export cohort participant registrations.', true),
  ('attendance_manager', 'Attendance Manager', 'Manage attendance logs, check-in sessions, and overrides.', true),
  ('certificate_manager', 'Certificate Manager', 'Design, issue, and revoke cohort participant certificates.', true),
  ('partnership_manager', 'Partnership Manager', 'Review, publish, and refund organisation partnerships.', true),
  ('gallery_manager', 'Gallery Manager', 'Curate cohort media galleries and visual archives.', true),
  ('communications_manager', 'Communications Manager', 'Send announcements, manage templates, and inspect delivery logs.', true)
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description;

-- Grant all permissions to super_admin
INSERT INTO ii.admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM ii.admin_roles r
CROSS JOIN ii.admin_permissions p
WHERE r.key = 'super_admin'
ON CONFLICT DO NOTHING;

-- Grant scoped permissions to specialist roles
INSERT INTO ii.admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM ii.admin_roles r
JOIN ii.admin_permissions p ON (
  (r.key = 'cohort_manager' AND p.key IN ('cohorts.read', 'cohorts.create', 'cohorts.update', 'cohorts.publish', 'people.manage', 'dp.manage')) OR
  (r.key = 'registration_manager' AND p.key IN ('cohorts.read', 'registrations.read', 'registrations.export', 'registrations.review')) OR
  (r.key = 'attendance_manager' AND p.key IN ('cohorts.read', 'attendance.read', 'attendance.manage', 'attendance.override')) OR
  (r.key = 'certificate_manager' AND p.key IN ('cohorts.read', 'certificates.read', 'certificates.issue', 'certificates.revoke')) OR
  (r.key = 'partnership_manager' AND p.key IN ('partnerships.read', 'partnerships.review', 'partnerships.publish', 'partnerships.refund')) OR
  (r.key = 'gallery_manager' AND p.key IN ('cohorts.read', 'gallery.manage')) OR
  (r.key = 'communications_manager' AND p.key IN ('cohorts.read', 'registrations.read', 'communications.send'))
)
ON CONFLICT DO NOTHING;
