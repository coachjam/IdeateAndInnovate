import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  iiSchema,
  iiCohorts,
  iiAdminProfiles,
  iiRegistrations,
} from "./iiCore";
import { iiMediaAssets } from "./iiTablesPhase5";
import type { CertificateRenderConfig } from "./iiPhase6";

export const iiCertificateTemplateStatusEnum = iiSchema.enum(
  "certificate_template_status",
  ["draft", "published", "archived"],
);

export const iiCertificateStatusEnum = iiSchema.enum("certificate_status", [
  "issued",
  "revoked",
  "superseded",
]);

export const iiCertificateJobStatusEnum = iiSchema.enum("certificate_job_status", [
  "queued",
  "processing",
  "completed",
  "failed",
]);

export const iiCertificateTemplates = iiSchema.table(
  "certificate_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull().default(1),
    name: text("name").notNull(),
    templateAssetId: uuid("template_asset_id")
      .notNull()
      .references(() => iiMediaAssets.id, { onDelete: "restrict" }),
    renderConfiguration: jsonb("render_configuration")
      .$type<CertificateRenderConfig>()
      .notNull(),
    status: iiCertificateTemplateStatusEnum("status").notNull().default("draft"),
    isActive: boolean("is_active").notNull().default(false),
    createdBy: uuid("created_by").references(() => iiAdminProfiles.id, {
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
    index("idx_ii_cert_templates_cohort").on(
      table.cohortId,
      table.isActive,
      table.status,
    ),
  ],
);

export const iiCertificateEligibilitySnapshots = iiSchema.table(
  "certificate_eligibility_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => iiRegistrations.id, { onDelete: "cascade" }),
    attendedSessionsCount: integer("attended_sessions_count").notNull().default(0),
    totalApplicableSessions: integer("total_applicable_sessions")
      .notNull()
      .default(0),
    attendanceRate: numeric("attendance_rate", { precision: 6, scale: 2 })
      .notNull()
      .default("0.00"),
    isEligible: boolean("is_eligible").notNull().default(false),
    policySnapshot: jsonb("policy_snapshot")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    evaluatedAt: timestamp("evaluated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    evaluatedBy: uuid("evaluated_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
  },
  table => [
    index("idx_ii_cert_eligibility_lookup").on(
      table.cohortId,
      table.registrationId,
      table.evaluatedAt,
    ),
  ],
);

export const iiCertificates = iiSchema.table(
  "certificates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => iiRegistrations.id, { onDelete: "cascade" }),
    certificateTemplateId: uuid("certificate_template_id")
      .notNull()
      .references(() => iiCertificateTemplates.id, { onDelete: "restrict" }),
    eligibilitySnapshotId: uuid("eligibility_snapshot_id").references(
      () => iiCertificateEligibilitySnapshots.id,
      { onDelete: "set null" },
    ),
    certificateId: text("certificate_id").notNull().unique(),
    certificateIdSuffix: text("certificate_id_suffix").notNull(),
    holderNameSnapshot: text("holder_name_snapshot").notNull(),
    normalizedHolderName: text("normalized_holder_name").notNull(),
    attendanceRateSnapshot: numeric("attendance_rate_snapshot", {
      precision: 6,
      scale: 2,
    }),
    eligibilityPolicySnapshot: jsonb("eligibility_policy_snapshot")
      .$type<Record<string, unknown>>(),
    status: iiCertificateStatusEnum("status").notNull().default("issued"),
    supersededById: uuid("superseded_by_id"),
    issuedAt: timestamp("issued_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    issuedBy: uuid("issued_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    revocationReason: text("revocation_reason"),
    assetPublicId: text("asset_public_id"),
    mediaAssetId: uuid("media_asset_id").references(() => iiMediaAssets.id, {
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
    index("idx_ii_certificates_lookup").on(
      table.cohortId,
      table.status,
      table.normalizedHolderName,
    ),
    index("idx_ii_certificates_suffix").on(
      table.cohortId,
      table.certificateIdSuffix,
    ),
    uniqueIndex("uq_ii_certificates_active")
      .on(table.cohortId, table.registrationId)
      .where(sql`status = 'issued'`),
  ],
);

export const iiCertificateIssuanceJobs = iiSchema.table(
  "certificate_issuance_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => iiRegistrations.id, { onDelete: "cascade" }),
    certificateIdFk: uuid("certificate_id_fk").references(
      () => iiCertificates.id,
      { onDelete: "set null" },
    ),
    status: iiCertificateJobStatusEnum("status").notNull().default("queued"),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastError: text("last_error"),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    triggeredBy: uuid("triggered_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  table => [
    index("idx_ii_cert_jobs_status").on(
      table.cohortId,
      table.status,
      table.createdAt,
    ),
  ],
);
