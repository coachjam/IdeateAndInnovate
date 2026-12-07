import {
  boolean,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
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
