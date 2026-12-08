-- ==============================================================================
-- Migration 0007: Phase 7 — Partnerships, Sponsors, Affiliates & Paystack Payments
-- ==============================================================================

CREATE TYPE ii.ii_partnership_type AS ENUM ('partner', 'sponsor', 'affiliate');
CREATE TYPE ii.ii_contribution_type AS ENUM ('free', 'monetary', 'in_kind');
CREATE TYPE ii.ii_partnership_application_status AS ENUM (
  'submitted',
  'pending_payment',
  'payment_confirmed',
  'pending_review',
  'clarification_requested',
  'approved',
  'rejected',
  'published',
  'withdrawn',
  'refunded_or_cancelled'
);
CREATE TYPE ii.ii_invite_status AS ENUM ('not_sent', 'queued', 'sent', 'failed');
CREATE TYPE ii.ii_assessment_status AS ENUM ('pending', 'verified', 'declined');
CREATE TYPE ii.ii_payment_status AS ENUM (
  'initialized',
  'pending',
  'confirmed',
  'failed',
  'abandoned',
  'refunded'
);

CREATE TABLE IF NOT EXISTS ii.cohort_invitation_settings (
  cohort_id UUID PRIMARY KEY REFERENCES ii.cohorts(id) ON DELETE CASCADE,
  committee_invite_link TEXT,
  invite_instructions TEXT,
  updated_by UUID REFERENCES ii.admin_profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ii.partnership_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_reference TEXT NOT NULL UNIQUE,
  organisation_id UUID NOT NULL REFERENCES ii.organisations(id) ON DELETE CASCADE,
  cohort_id UUID REFERENCES ii.cohorts(id) ON DELETE SET NULL,
  partnership_type ii.ii_partnership_type NOT NULL,
  contribution_type ii.ii_contribution_type NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL DEFAULT '',
  organisation_description TEXT NOT NULL DEFAULT '',
  proposal JSONB NOT NULL DEFAULT '{}',
  application_status ii.ii_partnership_application_status NOT NULL DEFAULT 'submitted',
  committee_invite_status ii.ii_invite_status NOT NULL DEFAULT 'not_sent',
  committee_invite_sent_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_by UUID REFERENCES ii.admin_profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ii_partnership_apps_cohort_status ON ii.partnership_applications(cohort_id, application_status);
CREATE INDEX idx_ii_partnership_apps_org ON ii.partnership_applications(organisation_id);

CREATE TABLE IF NOT EXISTS ii.partnership_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES ii.partnership_applications(id) ON DELETE CASCADE,
  author_admin_id UUID REFERENCES ii.admin_profiles(id) ON DELETE SET NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ii_partnership_notes_app ON ii.partnership_notes(application_id);

CREATE TABLE IF NOT EXISTS ii.partnership_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL UNIQUE REFERENCES ii.partnership_applications(id) ON DELETE CASCADE,
  contribution_type ii.ii_contribution_type NOT NULL,
  proposed_amount_minor BIGINT,
  currency TEXT NOT NULL DEFAULT 'NGN',
  minimum_at_submission_minor BIGINT,
  in_kind_description TEXT,
  assessment_status ii.ii_assessment_status NOT NULL DEFAULT 'pending',
  assessment_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ii.partnership_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES ii.partnership_applications(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'paystack',
  provider_reference TEXT NOT NULL UNIQUE,
  amount_minor BIGINT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  payment_status ii.ii_payment_status NOT NULL DEFAULT 'initialized',
  initialization_payload_reference TEXT,
  provider_event_reference TEXT UNIQUE,
  split_code TEXT,
  verified_at TIMESTAMPTZ,
  raw_summary JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ii_partnership_payments_app ON ii.partnership_payments(application_id);
CREATE INDEX IF NOT EXISTS idx_ii_partnership_payments_status ON ii.partnership_payments(payment_status);

CREATE TABLE IF NOT EXISTS ii.payment_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'paystack',
  webhook_url TEXT,
  webhook_url_code TEXT,
  fallback_callback_url TEXT,
  split_code TEXT,
  last_webhook_check_at TIMESTAMPTZ,
  last_webhook_check_status TEXT NOT NULL DEFAULT 'untested',
  last_webhook_check_error TEXT,
  api_sync_status TEXT NOT NULL DEFAULT 'not_attempted',
  updated_by UUID REFERENCES ii.admin_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ii_payment_settings_provider ON ii.payment_settings(provider);

CREATE TABLE IF NOT EXISTS ii.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'paystack',
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  reference TEXT,
  payload JSONB NOT NULL DEFAULT '{}',
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  processing_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ii_payment_webhooks_ref ON ii.payment_webhook_events(reference);
CREATE INDEX IF NOT EXISTS idx_ii_payment_webhooks_type ON ii.payment_webhook_events(event_type);

ALTER TABLE ii.partnership_payments ADD COLUMN IF NOT EXISTS split_code TEXT;

ALTER TABLE ii.cohort_invitation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.partnership_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.partnership_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.partnership_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.partnership_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.payment_webhook_events ENABLE ROW LEVEL SECURITY;
