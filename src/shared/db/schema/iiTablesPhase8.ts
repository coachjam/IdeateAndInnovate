import {
  boolean,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import {
  iiSchema,
  iiCohorts,
  iiAdminProfiles,
  iiOutboxEvents,
} from "./iiCore";

export const iiCommDeliveryStateEnum = iiSchema.enum("ii_comm_delivery_state", [
  "queued",
  "accepted_by_provider",
  "delivered",
  "soft_bounced",
  "hard_bounced",
  "blocked",
  "failed",
]);

export const iiBackgroundJobStatusEnum = iiSchema.enum("ii_background_job_status", [
  "queued",
  "processing",
  "completed",
  "failed",
  "dead_letter",
]);

export const iiJobAttemptOutcomeEnum = iiSchema.enum("ii_job_attempt_outcome", [
  "success",
  "retryable_error",
  "fatal_error",
]);

export const iiCommunicationTemplates = iiSchema.table(
  "communication_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    templateKey: text("template_key").notNull().unique(),
    name: text("name").notNull(),
    channel: text("channel").notNull().default("email"),
    version: integer("version").notNull().default(1),
    subjectTemplate: text("subject_template").notNull(),
    textTemplate: text("text_template").notNull(),
    htmlTemplate: text("html_template"),
    allowedVariables: jsonb("allowed_variables")
      .$type<string[]>()
      .notNull()
      .default([]),
    isActive: boolean("is_active").notNull().default(true),
    updatedBy: uuid("updated_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("idx_ii_comm_templates_key").on(table.templateKey),
    index("idx_ii_comm_templates_active").on(table.isActive),
  ],
);

export const iiCommunicationCampaigns = iiSchema.table(
  "communication_campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id").references(() => iiCohorts.id, {
      onDelete: "set null",
    }),
    audienceFilter: jsonb("audience_filter")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    templateId: uuid("template_id").references(
      () => iiCommunicationTemplates.id,
      { onDelete: "set null" },
    ),
    subject: text("subject").notNull(),
    bodyText: text("body_text").notNull(),
    bodyHtml: text("body_html"),
    totalRecipients: integer("total_recipients").notNull().default(0),
    status: text("status").notNull().default("draft"),
    createdBy: uuid("created_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  table => [
    index("idx_ii_comm_campaigns_cohort").on(table.cohortId, table.status),
  ],
);

export const iiCommunicationDeliveries = iiSchema.table(
  "communication_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id").references(
      () => iiCommunicationCampaigns.id,
      { onDelete: "cascade" },
    ),
    outboxEventId: uuid("outbox_event_id").references(
      () => iiOutboxEvents.id,
      { onDelete: "set null" },
    ),
    eventKey: text("event_key").notNull(),
    cohortId: uuid("cohort_id").references(() => iiCohorts.id, {
      onDelete: "set null",
    }),
    recipientEmail: text("recipient_email").notNull(),
    recipientRefType: text("recipient_ref_type")
      .notNull()
      .default("registration"),
    recipientRefId: uuid("recipient_ref_id"),
    provider: text("provider").notNull().default("brevo"),
    providerMessageId: text("provider_message_id"),
    deliveryState: iiCommDeliveryStateEnum("delivery_state")
      .notNull()
      .default("queued"),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastError: text("last_error"),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("idx_ii_comm_deliveries_recipient").on(table.recipientEmail),
    index("idx_ii_comm_deliveries_state").on(table.deliveryState),
    index("idx_ii_comm_deliveries_msg_id").on(table.providerMessageId),
    index("idx_ii_comm_deliveries_cohort").on(table.cohortId),
  ],
);

export const iiProviderWebhookEvents = iiSchema.table(
  "provider_webhook_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull().default("brevo"),
    providerEventId: text("provider_event_id").notNull().unique(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    processingError: text("processing_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("idx_ii_provider_events_prov").on(table.provider, table.eventType),
  ],
);

export const iiBackgroundJobs = iiSchema.table(
  "background_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobType: text("job_type").notNull(),
    payloadSchemaVersion: integer("payload_schema_version").notNull().default(1),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    status: iiBackgroundJobStatusEnum("status").notNull().default("queued"),
    attemptCount: integer("attempt_count").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    leaseOwner: text("lease_owner"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    lastErrorSummary: text("last_error_summary"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  table => [
    index("idx_ii_jobs_claim").on(
      table.status,
      table.nextAttemptAt,
      table.leaseExpiresAt,
    ),
    index("idx_ii_jobs_type").on(table.jobType),
  ],
);

export const iiJobAttempts = iiSchema.table(
  "job_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => iiBackgroundJobs.id, { onDelete: "cascade" }),
    attemptNumber: integer("attempt_number").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    outcome: iiJobAttemptOutcomeEnum("outcome").notNull(),
    errorSummary: text("error_summary"),
  },
  table => [
    index("idx_ii_job_attempts_job").on(table.jobId, table.attemptNumber),
  ],
);

export type IiCommunicationTemplate = typeof iiCommunicationTemplates.$inferSelect;
export type IiCommunicationCampaign = typeof iiCommunicationCampaigns.$inferSelect;
export type IiCommunicationDelivery = typeof iiCommunicationDeliveries.$inferSelect;
export type IiProviderWebhookEvent = typeof iiProviderWebhookEvents.$inferSelect;
export type IiBackgroundJob = typeof iiBackgroundJobs.$inferSelect;
export type IiJobAttempt = typeof iiJobAttempts.$inferSelect;
