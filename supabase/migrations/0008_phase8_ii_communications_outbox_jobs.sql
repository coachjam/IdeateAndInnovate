-- ==============================================================================
-- Migration 0008: Phase 8 — Communications Engine, Outbox Worker, Brevo Webhooks & Jobs
-- ==============================================================================

CREATE TYPE ii.ii_comm_delivery_state AS ENUM (
  'queued',
  'accepted_by_provider',
  'delivered',
  'soft_bounced',
  'hard_bounced',
  'blocked',
  'failed'
);

CREATE TYPE ii.ii_background_job_status AS ENUM (
  'queued',
  'processing',
  'completed',
  'failed',
  'dead_letter'
);

CREATE TYPE ii.ii_job_attempt_outcome AS ENUM (
  'success',
  'retryable_error',
  'fatal_error'
);

CREATE TABLE IF NOT EXISTS ii.communication_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'email',
  version INTEGER NOT NULL DEFAULT 1,
  subject_template TEXT NOT NULL,
  text_template TEXT NOT NULL,
  html_template TEXT,
  allowed_variables JSONB NOT NULL DEFAULT '[]',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES ii.admin_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ii_comm_templates_key ON ii.communication_templates(template_key);
CREATE INDEX IF NOT EXISTS idx_ii_comm_templates_active ON ii.communication_templates(is_active);

CREATE TABLE IF NOT EXISTS ii.communication_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id UUID REFERENCES ii.cohorts(id) ON DELETE SET NULL,
  audience_filter JSONB NOT NULL DEFAULT '{}',
  template_id UUID REFERENCES ii.communication_templates(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  body_html TEXT,
  total_recipients INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  created_by UUID REFERENCES ii.admin_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_ii_comm_campaigns_cohort ON ii.communication_campaigns(cohort_id, status);

CREATE TABLE IF NOT EXISTS ii.communication_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID REFERENCES ii.communication_campaigns(id) ON DELETE CASCADE,
  outbox_event_id UUID REFERENCES ii.outbox_events(id) ON DELETE SET NULL,
  event_key TEXT NOT NULL,
  cohort_id UUID REFERENCES ii.cohorts(id) ON DELETE SET NULL,
  recipient_email TEXT NOT NULL,
  recipient_ref_type TEXT NOT NULL DEFAULT 'registration',
  recipient_ref_id UUID,
  provider TEXT NOT NULL DEFAULT 'brevo',
  provider_message_id TEXT,
  delivery_state ii.ii_comm_delivery_state NOT NULL DEFAULT 'queued',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ii_comm_deliveries_recipient ON ii.communication_deliveries(recipient_email);
CREATE INDEX IF NOT EXISTS idx_ii_comm_deliveries_state ON ii.communication_deliveries(delivery_state);
CREATE INDEX IF NOT EXISTS idx_ii_comm_deliveries_msg_id ON ii.communication_deliveries(provider_message_id);
CREATE INDEX IF NOT EXISTS idx_ii_comm_deliveries_cohort ON ii.communication_deliveries(cohort_id);

CREATE TABLE IF NOT EXISTS ii.provider_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'brevo',
  provider_event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  processed_at TIMESTAMPTZ,
  processing_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ii_provider_events_prov ON ii.provider_webhook_events(provider, event_type);

CREATE TABLE IF NOT EXISTS ii.background_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type TEXT NOT NULL,
  payload_schema_version INTEGER NOT NULL DEFAULT 1,
  payload JSONB NOT NULL DEFAULT '{}',
  idempotency_key TEXT NOT NULL UNIQUE,
  status ii.ii_background_job_status NOT NULL DEFAULT 'queued',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  last_error_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_ii_jobs_claim ON ii.background_jobs(status, next_attempt_at, lease_expires_at);
CREATE INDEX IF NOT EXISTS idx_ii_jobs_type ON ii.background_jobs(job_type);

CREATE TABLE IF NOT EXISTS ii.job_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES ii.background_jobs(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  outcome ii.ii_job_attempt_outcome NOT NULL,
  error_summary TEXT
);

CREATE INDEX IF NOT EXISTS idx_ii_job_attempts_job ON ii.job_attempts(job_id, attempt_number);

-- Enable RLS across Phase 8 tables
ALTER TABLE ii.communication_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.communication_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.communication_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.provider_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.background_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ii.job_attempts ENABLE ROW LEVEL SECURITY;
