import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { iiSchema, iiCohorts, iiAdminProfiles, iiRegistrations } from "./ii";
import type { PlacementCoordinates } from "./iiPhase5";
import type { UploadPurpose } from "../../../shared/media/cloudinary";

export const iiUploadPurposeEnum = iiSchema.enum("upload_purpose", [
  "dp_template",
  "dp_portrait",
  "dp_generated",
  "gallery",
  "certificate_template",
  "certificate_generated",
  "portrait",
  "org_logo",
]);

export const iiModerationStateEnum = iiSchema.enum("moderation_state", [
  "pending",
  "approved",
  "rejected",
  "archived",
]);

export const iiResourceTypeEnum = iiSchema.enum("resource_type", [
  "image",
  "video",
]);

export const iiDpGenStatusEnum = iiSchema.enum("dp_gen_status", [
  "queued",
  "completed",
  "failed",
]);

export const iiDpAccessPolicyEnum = iiSchema.enum("dp_access_policy", [
  "open",
  "registered_only",
]);

export const iiMediaAssets = iiSchema.table(
  "media_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull().default("cloudinary"),
    providerAssetId: text("provider_asset_id").notNull().unique(),
    resourceType: iiResourceTypeEnum("resource_type").notNull().default("image"),
    format: text("format").notNull().default("png"),
    secureUrl: text("secure_url").notNull(),
    width: integer("width"),
    height: integer("height"),
    bytes: integer("bytes").notNull().default(0),
    altText: text("alt_text"),
    uploadPurpose: iiUploadPurposeEnum("upload_purpose")
      .notNull()
      .default("gallery"),
    moderationState: iiModerationStateEnum("moderation_state")
      .notNull()
      .default("approved"),
    uploadedByAdminId: uuid("uploaded_by_admin_id").references(
      () => iiAdminProfiles.id,
      { onDelete: "set null" },
    ),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("idx_ii_media_assets_purpose").on(table.uploadPurpose),
    index("idx_ii_media_assets_moderation").on(table.moderationState),
  ],
);

export const iiCohortMedia = iiSchema.table(
  "cohort_media",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    mediaAssetId: uuid("media_asset_id")
      .notNull()
      .references(() => iiMediaAssets.id, { onDelete: "cascade" }),
    title: text("title"),
    caption: text("caption"),
    description: text("description"),
    displayOrder: integer("display_order").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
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
    index("idx_ii_cohort_media_published").on(
      table.cohortId,
      table.isPublished,
      table.displayOrder,
    ),
  ],
);

export const iiCentralGalleryItems = iiSchema.table(
  "central_gallery_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortMediaId: uuid("cohort_media_id")
      .notNull()
      .unique()
      .references(() => iiCohortMedia.id, { onDelete: "cascade" }),
    displayOrder: integer("display_order").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(true),
    featuredNote: text("featured_note"),
    addedBy: uuid("added_by").references(() => iiAdminProfiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  table => [
    index("idx_ii_central_gallery_published").on(
      table.isPublished,
      table.displayOrder,
    ),
  ],
);

export const iiDpTemplates = iiSchema.table(
  "dp_templates",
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
    canvasWidth: integer("canvas_width").notNull().default(1200),
    canvasHeight: integer("canvas_height").notNull().default(1200),
    placementConfig: jsonb("placement_config")
      .$type<PlacementCoordinates>()
      .notNull(),
    defaultShareText: text("default_share_text")
      .notNull()
      .default("Proudly attending Ideate & Innovate! Join me."),
    isPublished: boolean("is_published").notNull().default(false),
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
    index("idx_ii_dp_templates_active").on(
      table.cohortId,
      table.isActive,
      table.isPublished,
    ),
  ],
);

export const iiDpGenerationRequests = iiSchema.table(
  "dp_generation_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => iiCohorts.id, { onDelete: "cascade" }),
    dpTemplateId: uuid("dp_template_id")
      .notNull()
      .references(() => iiDpTemplates.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id").references(
      () => iiRegistrations.id,
      { onDelete: "set null" },
    ),
    displayName: text("display_name").notNull(),
    sourcePortraitAssetId: uuid("source_portrait_asset_id")
      .notNull()
      .references(() => iiMediaAssets.id, { onDelete: "cascade" }),
    generatedAssetId: uuid("generated_asset_id").references(
      () => iiMediaAssets.id,
      { onDelete: "set null" },
    ),
    status: iiDpGenStatusEnum("status").notNull().default("queued"),
    errorMessage: text("error_message"),
    requestIpHash: text("request_ip_hash"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  table => [
    index("idx_ii_dp_gen_cohort").on(table.cohortId, table.createdAt),
  ],
);
