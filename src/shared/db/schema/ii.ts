import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const iiSchema = pgSchema("ii");

export const iiAdminStatusEnum = iiSchema.enum("admin_status", [
  "invited",
  "active",
  "suspended",
]);

export const iiAdminProfiles = iiSchema.table(
  "admin_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    authUserId: uuid("auth_user_id").unique(),
    legacyUserId: integer("legacy_user_id").unique(),
    email: text("email").notNull(),
    normalizedEmail: text("normalized_email").notNull().unique(),
    fullName: text("full_name").notNull().default(""),
    status: iiAdminStatusEnum("status").notNull().default("active"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid("created_by"),
    updatedBy: uuid("updated_by"),
  },
  table => [
    index("idx_ii_admin_profiles_status").on(table.status),
    index("idx_ii_admin_profiles_legacy_user_id").on(table.legacyUserId),
  ],
);

export const iiAdminRoles = iiSchema.table("admin_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  isSystem: boolean("is_system").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const iiAdminPermissions = iiSchema.table(
  "admin_permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: text("key").notNull().unique(),
    module: text("module").notNull(),
    description: text("description").notNull().default(""),
  },
  table => [index("idx_ii_admin_permissions_module").on(table.module)],
);

export const iiAdminRolePermissions = iiSchema.table(
  "admin_role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => iiAdminRoles.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => iiAdminPermissions.id, { onDelete: "cascade" }),
  },
  table => [primaryKey({ columns: [table.roleId, table.permissionId] })],
);

export const iiAdminUserRoles = iiSchema.table(
  "admin_user_roles",
  {
    adminProfileId: uuid("admin_profile_id")
      .notNull()
      .references(() => iiAdminProfiles.id, { onDelete: "cascade" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => iiAdminRoles.id, { onDelete: "cascade" }),
    assignedBy: uuid("assigned_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [primaryKey({ columns: [table.adminProfileId, table.roleId] })],
);

export const iiAdminInvitations = iiSchema.table(
  "admin_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    normalizedEmail: text("normalized_email").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    roleIds: jsonb("role_ids").$type<string[]>().notNull().default([]),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index("idx_ii_admin_invitations_normalized_email").on(table.normalizedEmail),
    index("idx_ii_admin_invitations_expires_at").on(table.expiresAt),
  ],
);

export const iiAuditLogs = iiSchema.table(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorAdminId: uuid("actor_admin_id").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    actorEmailSnapshot: text("actor_email_snapshot").notNull().default("system"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    correlationId: text("correlation_id").notNull(),
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default({}),
    ipHash: text("ip_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index("idx_ii_audit_logs_created_at").on(table.createdAt),
    index("idx_ii_audit_logs_action").on(table.action),
    index("idx_ii_audit_logs_entity").on(table.entityType, table.entityId),
    index("idx_ii_audit_logs_correlation_id").on(table.correlationId),
  ],
);

export type IiAdminStatus = "invited" | "active" | "suspended";
export type IiAdminProfile = typeof iiAdminProfiles.$inferSelect;
export type NewIiAdminProfile = typeof iiAdminProfiles.$inferInsert;
export type IiAdminRole = typeof iiAdminRoles.$inferSelect;
export type IiAdminPermission = typeof iiAdminPermissions.$inferSelect;
export type IiAdminInvitation = typeof iiAdminInvitations.$inferSelect;
export type IiAuditLog = typeof iiAuditLogs.$inferSelect;

// -----------------------------------------------------------------------------
// Phase 2 — Cohorts, Configuration, Announcements, FAQs, Faces of I&I & Content
// -----------------------------------------------------------------------------

export type CohortStatus = "draft" | "upcoming" | "active" | "completed" | "archived";
export type CohortSectionKey =
  | "overview"
  | "objectives"
  | "audience"
  | "eligibility"
  | "delivery"
  | "schedule"
  | "registration"
  | "announcements"
  | "services"
  | "gallery"
  | "partners"
  | "people"
  | "faqs";

export type CohortPageSectionItem = {
  key: CohortSectionKey;
  visible: boolean;
  order: number;
};

export type CohortParticipantServicesConfig = {
  registrationEnabled: boolean;
  registrationLabel: string;
  attendanceVisible: boolean;
  dpVisible: boolean;
  certificateVisible: boolean;
  galleryVisible: boolean;
};

export type CohortAttendancePolicy = {
  minimumCheckInsRequired: number;
  allowSelfCheckIn: boolean;
  lateCountsAsPresent?: boolean;
  excusedCountsAsPresent?: boolean;
};

export type CohortCertificatePolicy = {
  requireRegistration: boolean;
  minimumAttendanceCount: number;
};

export type SocialLinkItem = {
  label: string;
  url: string;
};

export type OrgProfileStatus = "draft" | "approved" | "published" | "archived";
export type CohortPersonCategory =
  | "speaker"
  | "host"
  | "contributor"
  | "special_guest"
  | "iconic_face";
export type CohortOrgCategory = "partner" | "sponsor" | "affiliate";

export const iiCohortStatusEnum = iiSchema.enum("cohort_status", [
  "draft",
  "upcoming",
  "active",
  "completed",
  "archived",
]);

export const iiRegistrationModeEnum = iiSchema.enum("registration_mode", [
  "automatic",
  "manual",
]);

export const iiIssuanceModeEnum = iiSchema.enum("issuance_mode", [
  "automatic",
  "manual",
]);

export const iiDpAccessPolicyEnum = iiSchema.enum("dp_access_policy", [
  "open",
  "registered_only",
]);

export const iiOrgProfileStatusEnum = iiSchema.enum("org_profile_status", [
  "draft",
  "approved",
  "published",
  "archived",
]);

export const iiCohortPersonCategoryEnum = iiSchema.enum(
  "cohort_person_category",
  ["speaker", "host", "contributor", "special_guest", "iconic_face"],
);

export const iiCohortOrgCategoryEnum = iiSchema.enum("cohort_org_category", [
  "partner",
  "sponsor",
  "affiliate",
]);

export const iiCohorts = iiSchema.table(
  "cohorts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    editionLabel: text("edition_label").notNull().default(""),
    theme: text("theme").notNull().default(""),
    summary: text("summary").notNull().default(""),
    description: text("description").notNull().default(""),
    objectives: jsonb("objectives").$type<string[]>().notNull().default([]),
    audience: jsonb("audience").$type<string[]>().notNull().default([]),
    eligibility: jsonb("eligibility").$type<string[]>().notNull().default([]),
    deliveryMode: text("delivery_mode").notNull().default("Hybrid"),
    timezone: text("timezone").notNull().default("Africa/Lagos"),
    status: iiCohortStatusEnum("status").notNull().default("draft"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    registrationOpensAt: timestamp("registration_opens_at", { withTimezone: true }),
    registrationClosesAt: timestamp("registration_closes_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    coverImageUrl: text("cover_image_url"),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    createdBy: uuid("created_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    updatedBy: uuid("updated_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index("idx_ii_cohorts_status_published").on(table.status, table.publishedAt)],
);

export const iiCohortConfigurations = iiSchema.table("cohort_configurations", {
  cohortId: uuid("cohort_id")
    .primaryKey()
    .references(() => iiCohorts.id, { onDelete: "cascade" }),
  registrationMode: iiRegistrationModeEnum("registration_mode")
    .notNull()
    .default("automatic"),
  attendanceEnabled: boolean("attendance_enabled").notNull().default(false),
  attendancePolicy: jsonb("attendance_policy")
    .$type<CohortAttendancePolicy>()
    .notNull()
    .default({ minimumCheckInsRequired: 1, allowSelfCheckIn: true }),
  certificateIssuanceMode: iiIssuanceModeEnum("certificate_issuance_mode")
    .notNull()
    .default("automatic"),
  certificateReleaseAt: timestamp("certificate_release_at", { withTimezone: true }),
  certificatePolicy: jsonb("certificate_policy")
    .$type<CohortCertificatePolicy>()
    .notNull()
    .default({ requireRegistration: true, minimumAttendanceCount: 1 }),
  dpEnabled: boolean("dp_enabled").notNull().default(false),
  dpAccessPolicy: iiDpAccessPolicyEnum("dp_access_policy")
    .notNull()
    .default("open"),
  galleryEnabled: boolean("gallery_enabled").notNull().default(false),
  partnershipEnabled: boolean("partnership_enabled").notNull().default(true),
  pageSections: jsonb("page_sections")
    .$type<CohortPageSectionItem[]>()
    .notNull()
    .default([]),
  participantServices: jsonb("participant_services")
    .$type<CohortParticipantServicesConfig>()
    .notNull()
    .default({
      registrationEnabled: true,
      registrationLabel: "Register for cohort",
      attendanceVisible: true,
      dpVisible: true,
      certificateVisible: true,
      galleryVisible: true,
    }),
  officialGroupLink: text("official_group_link"),
  officialChannelLink: text("official_channel_link"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const iiCohortAnnouncements = iiSchema.table(
  "cohort_announcements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    isPublished: boolean("is_published").notNull().default(true),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    displayOrder: integer("display_order").notNull().default(0),
    createdBy: uuid("created_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index("idx_ii_cohort_announcements_cohort_order").on(
      table.cohortId,
      table.isPublished,
      table.displayOrder,
    ),
  ],
);

export const iiCohortFaqs = iiSchema.table(
  "cohort_faqs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id").references(() => iiCohorts.id, {
      onDelete: "cascade",
    }),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index("idx_ii_cohort_faqs_cohort_order").on(
      table.cohortId,
      table.isPublished,
      table.displayOrder,
    ),
  ],
);

export const iiPeople = iiSchema.table(
  "people",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fullName: text("full_name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    portraitAssetUrl: text("portrait_asset_url"),
    portraitAssetId: text("portrait_asset_id"),
    roleDesignation: text("role_designation").notNull().default(""),
    bio: text("bio").notNull().default(""),
    websiteUrl: text("website_url"),
    socialLinks: jsonb("social_links").$type<SocialLinkItem[]>().notNull().default([]),
    isPublished: boolean("is_published").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index("idx_ii_people_normalized_name").on(table.normalizedName)],
);

export const iiOrganisations = iiSchema.table(
  "organisations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    officialName: text("official_name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    logoAssetUrl: text("logo_asset_url"),
    logoAssetId: text("logo_asset_id"),
    websiteUrl: text("website_url"),
    officialSocialLinks: jsonb("official_social_links")
      .$type<SocialLinkItem[]>()
      .notNull()
      .default([]),
    approvedDescription: text("approved_description").notNull().default(""),
    profileStatus: iiOrgProfileStatusEnum("profile_status")
      .notNull()
      .default("published"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index("idx_ii_organisations_normalized_name").on(table.normalizedName)],
);

export const iiCohortPeople = iiSchema.table(
  "cohort_people",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => iiPeople.id, { onDelete: "cascade" }),
    category: iiCohortPersonCategoryEnum("category").notNull().default("speaker"),
    roleTitle: text("role_title").notNull().default(""),
    sessionTopic: text("session_topic").notNull().default(""),
    displayOrder: integer("display_order").notNull().default(0),
    published: boolean("published").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index("idx_ii_cohort_people_lookup").on(
      table.cohortId,
      table.published,
      table.displayOrder,
    ),
  ],
);

export const iiCohortOrganisations = iiSchema.table(
  "cohort_organisations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => iiOrganisations.id, { onDelete: "cascade" }),
    category: iiCohortOrgCategoryEnum("category").notNull().default("partner"),
    roleTitle: text("role_title").notNull().default(""),
    displayOrder: integer("display_order").notNull().default(0),
    published: boolean("published").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index("idx_ii_cohort_orgs_lookup").on(
      table.cohortId,
      table.published,
      table.displayOrder,
    ),
  ],
);

export const iiSiteSettings = iiSchema.table("site_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  featuredCohortId: uuid("featured_cohort_id").references(() => iiCohorts.id, {
    onDelete: "set null",
  }),
  heroHeadline: text("hero_headline").notNull().default("Learn. Build. Innovate."),
  heroSubheadline: text("hero_subheadline")
    .notNull()
    .default(
      "Organised by Aurelith — a practical learning and innovation platform connecting curious minds with cohorts, builders, and community opportunities.",
    ),
  aboutShortText: text("about_short_text")
    .notNull()
    .default(
      "IDEATE & INNOVATE (I&I) helps students, beginners, and aspiring creators explore ideas, acquire practical skills, and build meaningful solutions.",
    ),
  supportEmail: text("support_email").notNull().default(""),
  supportWhatsapp: text("support_whatsapp").notNull().default(""),
  aurelithWebsiteUrl: text("aurelith_website_url").notNull().default(""),
  aurelithSocialLinks: jsonb("aurelith_social_links")
    .$type<SocialLinkItem[]>()
    .notNull()
    .default([]),
  aurelianCommunityUrl: text("aurelian_community_url").notNull().default(""),
  defaultMinimumContributionKobo: integer("default_minimum_contribution_kobo"),
  defaultCurrency: text("default_currency").notNull().default("NGN"),
  updatedBy: uuid("updated_by").references(() => iiAdminProfiles.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const iiSiteFaqs = iiSchema.table(
  "site_faqs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    category: text("category").notNull().default("General"),
    displayOrder: integer("display_order").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index("idx_ii_site_faqs_published_order").on(
      table.isPublished,
      table.displayOrder,
    ),
  ],
);

export const iiRegistrationStatusEnum = iiSchema.enum("registration_status", [
  "pending",
  "accepted",
  "rejected",
  "withdrawn",
  "waitlisted",
]);

export const iiFormFieldTypeEnum = iiSchema.enum("form_field_type", [
  "text",
  "textarea",
  "email",
  "phone",
  "select",
  "multiselect",
  "checkbox",
  "url",
  "country",
]);

export const iiFormVersionStatusEnum = iiSchema.enum("form_version_status", [
  "draft",
  "published",
  "archived",
]);

export const iiOutboxStatusEnum = iiSchema.enum("outbox_status", [
  "pending",
  "processing",
  "completed",
  "failed",
  "dead_letter",
]);

export type RegistrationStatus =
  (typeof iiRegistrationStatusEnum.enumValues)[number];
export type FormFieldType = (typeof iiFormFieldTypeEnum.enumValues)[number];
export type FormVersionStatus =
  (typeof iiFormVersionStatusEnum.enumValues)[number];
export type OutboxStatus = (typeof iiOutboxStatusEnum.enumValues)[number];

export type FormFieldValidationRules = {
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  patternMessage?: string;
};

export const iiParticipants = iiSchema.table(
  "participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fullName: text("full_name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    email: text("email").notNull(),
    normalizedEmail: text("normalized_email").notNull(),
    phone: text("phone").notNull().default(""),
    normalizedPhone: text("normalized_phone").notNull().default(""),
    location: text("location").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    uniqueIndex("uq_ii_participants_normalized_email").on(table.normalizedEmail),
    index("idx_ii_participants_normalized_name").on(table.normalizedName),
  ],
);

export const iiRegistrationFormVersions = iiSchema.table(
  "registration_form_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    status: iiFormVersionStatusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    uniqueIndex("uq_ii_form_versions_cohort_version").on(
      table.cohortId,
      table.versionNumber,
    ),
    index("idx_ii_form_versions_cohort_status").on(table.cohortId, table.status),
  ],
);

export const iiRegistrationFormFields = iiSchema.table(
  "registration_form_fields",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    formVersionId: uuid("form_version_id")
      .notNull()
      .references(() => iiRegistrationFormVersions.id, { onDelete: "cascade" }),
    fieldKey: text("field_key").notNull(),
    label: text("label").notNull(),
    fieldType: iiFormFieldTypeEnum("field_type").notNull().default("text"),
    placeholder: text("placeholder").notNull().default(""),
    helpText: text("help_text").notNull().default(""),
    options: jsonb("options").$type<string[]>().notNull().default([]),
    isRequired: boolean("is_required").notNull().default(false),
    validationRules: jsonb("validation_rules")
      .$type<FormFieldValidationRules>()
      .notNull()
      .default({}),
    displayOrder: integer("display_order").notNull().default(0),
  },
  table => [
    uniqueIndex("uq_ii_form_fields_version_key").on(
      table.formVersionId,
      table.fieldKey,
    ),
    index("idx_ii_form_fields_version_order").on(
      table.formVersionId,
      table.displayOrder,
    ),
  ],
);

export const iiRegistrations = iiSchema.table(
  "registrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    participantId: uuid("participant_id")
      .notNull()
      .references(() => iiParticipants.id, { onDelete: "cascade" }),
    formVersionId: uuid("form_version_id")
      .notNull()
      .references(() => iiRegistrationFormVersions.id, { onDelete: "restrict" }),
    registrationReference: text("registration_reference").notNull().unique(),
    status: iiRegistrationStatusEnum("status").notNull().default("pending"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedBy: uuid("reviewed_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    reviewNote: text("review_note").notNull().default(""),
    source: text("source").notNull().default("web"),
    consentVersion: text("consent_version").notNull().default("2026-01"),
    consentAcceptedAt: timestamp("consent_accepted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    uniqueIndex("uq_ii_registrations_active_cohort_participant")
      .on(table.cohortId, table.participantId)
      .where(sql`${table.status} IN ('pending', 'accepted', 'waitlisted')`),
    index("idx_ii_registrations_cohort_status").on(
      table.cohortId,
      table.status,
      table.submittedAt,
    ),
    index("idx_ii_registrations_participant").on(table.participantId),
    index("idx_ii_registrations_form_version").on(table.formVersionId),
  ],
);

export const iiRegistrationAnswers = iiSchema.table(
  "registration_answers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => iiRegistrations.id, { onDelete: "cascade" }),
    formVersionId: uuid("form_version_id")
      .notNull()
      .references(() => iiRegistrationFormVersions.id, { onDelete: "restrict" }),
    fieldKey: text("field_key").notNull(),
    valueText: text("value_text"),
    valueJson: jsonb("value_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    uniqueIndex("uq_ii_reg_answers_reg_field").on(
      table.registrationId,
      table.fieldKey,
    ),
    index("idx_ii_reg_answers_registration").on(table.registrationId),
  ],
);

export const iiOutboxEvents = iiSchema.table(
  "outbox_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventType: text("event_type").notNull(),
    payloadVersion: integer("payload_version").notNull().default(1),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    status: iiOutboxStatusEnum("status").notNull().default("pending"),
    attemptCount: integer("attempt_count").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    claimedBy: text("claimed_by"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  table => [
    index("idx_ii_outbox_pending").on(table.status, table.nextAttemptAt),
  ],
);

export const iiAttendanceSessionStatusEnum = iiSchema.enum(
  "attendance_session_status",
  ["scheduled", "open", "closed", "cancelled"],
);

export const iiAttendanceStatusEnum = iiSchema.enum("attendance_status", [
  "present",
  "late",
  "excused",
]);

export const iiAttendanceVerificationEnum = iiSchema.enum(
  "attendance_verification",
  ["email_otp", "admin_override"],
);

export type AttendanceSessionStatus =
  (typeof iiAttendanceSessionStatusEnum.enumValues)[number];
export type AttendanceRecordStatus =
  (typeof iiAttendanceStatusEnum.enumValues)[number];
export type AttendanceVerificationMethod =
  (typeof iiAttendanceVerificationEnum.enumValues)[number];

export const iiAttendanceSessions = iiSchema.table(
  "attendance_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sessionDate: date("session_date").notNull(),
    opensAt: timestamp("opens_at", { withTimezone: true }).notNull(),
    closesAt: timestamp("closes_at", { withTimezone: true }).notNull(),
    lateCutoffAt: timestamp("late_cutoff_at", { withTimezone: true }),
    status: iiAttendanceSessionStatusEnum("status")
      .notNull()
      .default("scheduled"),
    isApplicable: boolean("is_applicable").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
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
    index("idx_ii_attendance_sessions_lookup").on(
      table.cohortId,
      table.opensAt,
      table.closesAt,
      table.status,
    ),
  ],
);

export const iiAttendanceRecords = iiSchema.table(
  "attendance_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => iiAttendanceSessions.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => iiRegistrations.id, { onDelete: "cascade" }),
    markedAt: timestamp("marked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    attendanceStatus: iiAttendanceStatusEnum("attendance_status")
      .notNull()
      .default("present"),
    verificationMethod: iiAttendanceVerificationEnum("verification_method")
      .notNull()
      .default("email_otp"),
    overrideBy: uuid("override_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    overrideReason: text("override_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    uniqueIndex("uq_ii_attendance_records_session_reg").on(
      table.sessionId,
      table.registrationId,
    ),
    index("idx_ii_attendance_records_cohort_reg").on(
      table.cohortId,
      table.registrationId,
    ),
  ],
);

export const iiAttendanceVerificationChallenges = iiSchema.table(
  "attendance_verification_challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => iiAttendanceSessions.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => iiRegistrations.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attemptCount: integer("attempt_count").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    resendCount: integer("resend_count").notNull().default(0),
    usedAt: timestamp("used_at", { withTimezone: true }),
    requestIpHash: text("request_ip_hash"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("idx_ii_attendance_challenges_lookup").on(
      table.registrationId,
      table.sessionId,
      table.expiresAt,
    ),
  ],
);

export type IiCohort = typeof iiCohorts.$inferSelect;
export type NewIiCohort = typeof iiCohorts.$inferInsert;
export type IiCohortConfiguration = typeof iiCohortConfigurations.$inferSelect;
export type IiCohortAnnouncement = typeof iiCohortAnnouncements.$inferSelect;
export type IiCohortFaq = typeof iiCohortFaqs.$inferSelect;
export type IiPerson = typeof iiPeople.$inferSelect;
export type IiOrganisation = typeof iiOrganisations.$inferSelect;
export type IiCohortPerson = typeof iiCohortPeople.$inferSelect;
export type IiCohortOrganisation = typeof iiCohortOrganisations.$inferSelect;
export type IiSiteSettings = typeof iiSiteSettings.$inferSelect;
export type IiSiteFaq = typeof iiSiteFaqs.$inferSelect;
export type IiParticipant = typeof iiParticipants.$inferSelect;
export type IiRegistration = typeof iiRegistrations.$inferSelect;
export type IiRegistrationFormVersion =
  typeof iiRegistrationFormVersions.$inferSelect;
export type IiRegistrationFormField =
  typeof iiRegistrationFormFields.$inferSelect;
export type IiRegistrationAnswer = typeof iiRegistrationAnswers.$inferSelect;
export type IiOutboxEvent = typeof iiOutboxEvents.$inferSelect;
export type IiAttendanceSession = typeof iiAttendanceSessions.$inferSelect;
export type IiAttendanceRecord = typeof iiAttendanceRecords.$inferSelect;
export type IiAttendanceVerificationChallenge =
  typeof iiAttendanceVerificationChallenges.$inferSelect;
