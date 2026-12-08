import {
  bigint,
  boolean,
  index,
  jsonb,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import {
  iiSchema,
  iiCohorts,
  iiOrganisations,
  iiAdminProfiles,
} from "./iiCore";

export const iiPartnershipTypeEnum = iiSchema.enum("ii_partnership_type", [
  "partner",
  "sponsor",
  "affiliate",
]);

export const iiContributionTypeEnum = iiSchema.enum("ii_contribution_type", [
  "free",
  "monetary",
  "in_kind",
]);

export const iiPartnershipApplicationStatusEnum = iiSchema.enum(
  "ii_partnership_application_status",
  [
    "submitted",
    "pending_payment",
    "payment_confirmed",
    "pending_review",
    "clarification_requested",
    "approved",
    "rejected",
    "published",
    "withdrawn",
    "refunded_or_cancelled",
  ],
);

export const iiInviteStatusEnum = iiSchema.enum("ii_invite_status", [
  "not_sent",
  "queued",
  "sent",
  "failed",
]);

export const iiAssessmentStatusEnum = iiSchema.enum("ii_assessment_status", [
  "pending",
  "verified",
  "declined",
]);

export const iiPaymentStatusEnum = iiSchema.enum("ii_payment_status", [
  "initialized",
  "pending",
  "confirmed",
  "failed",
  "abandoned",
  "refunded",
]);

export const iiCohortInvitationSettings = iiSchema.table(
  "cohort_invitation_settings",
  {
    cohortId: uuid("cohort_id")
      .primaryKey()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    committeeInviteLink: text("committee_invite_link"),
    inviteInstructions: text("invite_instructions"),
    updatedBy: uuid("updated_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);

export const iiPartnershipApplications = iiSchema.table(
  "partnership_applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationReference: text("application_reference").notNull().unique(),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => iiOrganisations.id, { onDelete: "cascade" }),
    cohortId: uuid("cohort_id").references(() => iiCohorts.id, {
      onDelete: "set null",
    }),
    partnershipType: iiPartnershipTypeEnum("partnership_type").notNull(),
    contributionType: iiContributionTypeEnum("contribution_type").notNull(),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone").notNull().default(""),
    organisationDescription: text("organisation_description").notNull().default(""),
    proposal: jsonb("proposal").$type<Record<string, unknown>>().notNull().default({}),
    applicationStatus: iiPartnershipApplicationStatusEnum("application_status")
      .notNull()
      .default("submitted"),
    committeeInviteStatus: iiInviteStatusEnum("committee_invite_status")
      .notNull()
      .default("not_sent"),
    committeeInviteSentAt: timestamp("committee_invite_sent_at", {
      withTimezone: true,
    }),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    reviewedBy: uuid("reviewed_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("idx_ii_partnership_apps_cohort_status").on(
      table.cohortId,
      table.applicationStatus,
    ),
    index("idx_ii_partnership_apps_org").on(table.organisationId),
  ],
);

export const iiPartnershipNotes = iiSchema.table(
  "partnership_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => iiPartnershipApplications.id, { onDelete: "cascade" }),
    authorAdminId: uuid("author_admin_id").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    note: text("note").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("idx_ii_partnership_notes_app").on(table.applicationId),
  ],
);

export const iiPartnershipContributions = iiSchema.table(
  "partnership_contributions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id")
      .notNull()
      .unique()
      .references(() => iiPartnershipApplications.id, { onDelete: "cascade" }),
    contributionType: iiContributionTypeEnum("contribution_type").notNull(),
    proposedAmountMinor: bigint("proposed_amount_minor", { mode: "number" }),
    currency: text("currency").notNull().default("NGN"),
    minimumAtSubmissionMinor: bigint("minimum_at_submission_minor", {
      mode: "number",
    }),
    inKindDescription: text("in_kind_description"),
    assessmentStatus: iiAssessmentStatusEnum("assessment_status")
      .notNull()
      .default("pending"),
    assessmentNotes: text("assessment_notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);

export const iiPartnershipPayments = iiSchema.table(
  "partnership_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => iiPartnershipApplications.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("paystack"),
    providerReference: text("provider_reference").notNull().unique(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("NGN"),
    paymentStatus: iiPaymentStatusEnum("payment_status")
      .notNull()
      .default("initialized"),
    initializationPayloadReference: text("initialization_payload_reference"),
    providerEventReference: text("provider_event_reference").unique(),
    splitCode: text("split_code"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    rawSummary: jsonb("raw_summary").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("idx_ii_partnership_payments_app").on(table.applicationId),
    index("idx_ii_partnership_payments_status").on(table.paymentStatus),
  ],
);

export const iiPaymentSettings = iiSchema.table(
  "payment_settings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull().default("paystack"),
    webhookUrl: text("webhook_url"),
    webhookUrlCode: text("webhook_url_code"),
    fallbackCallbackUrl: text("fallback_callback_url"),
    splitCode: text("split_code"),
    lastWebhookCheckAt: timestamp("last_webhook_check_at", { withTimezone: true }),
    lastWebhookCheckStatus: text("last_webhook_check_status").notNull().default("untested"),
    lastWebhookCheckError: text("last_webhook_check_error"),
    apiSyncStatus: text("api_sync_status").notNull().default("not_attempted"),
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
    index("idx_ii_payment_settings_provider").on(table.provider),
  ],
);

export const iiPaymentWebhookEvents = iiSchema.table(
  "payment_webhook_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull().default("paystack"),
    eventId: text("event_id").notNull().unique(),
    eventType: text("event_type").notNull(),
    reference: text("reference"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    processed: boolean("processed").notNull().default(false),
    processingError: text("processing_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("idx_ii_payment_webhooks_ref").on(table.reference),
    index("idx_ii_payment_webhooks_type").on(table.eventType),
  ],
);

export type IiCohortInvitationSetting = typeof iiCohortInvitationSettings.$inferSelect;
export type IiPartnershipApplication = typeof iiPartnershipApplications.$inferSelect;
export type IiPartnershipNote = typeof iiPartnershipNotes.$inferSelect;
export type IiPartnershipContribution = typeof iiPartnershipContributions.$inferSelect;
export type IiPartnershipPayment = typeof iiPartnershipPayments.$inferSelect;
export type IiPaymentSetting = typeof iiPaymentSettings.$inferSelect;
export type IiPaymentWebhookEvent = typeof iiPaymentWebhookEvents.$inferSelect;
