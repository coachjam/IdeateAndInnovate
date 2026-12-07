import crypto from "node:crypto";
import { and, asc, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { getIiDb, withTransaction, type IiTxOrDb } from "../../shared/db";
import {
  iiAdminInvitations,
  iiAdminPermissions,
  iiAdminProfiles,
  iiAdminRolePermissions,
  iiAdminRoles,
  iiAdminUserRoles,
  type IiAdminInvitation,
  type IiAdminProfile,
  type IiAdminRole,
  type IiAdminStatus,
} from "../../shared/db/schema/ii";
import { normalizeEmail } from "../../shared/validation";
import { recordAuditEvent } from "../audit";
import { getIiMemoryStore } from "./memoryStore";
import {
  DEFAULT_ROLES,
  PERMISSION_CATALOG,
  type PermissionKey,
  ROLE_KEYS,
} from "./permissions";

export type AdminProfileWithRoles = {
  id: string;
  authUserId: string | null;
  legacyUserId: number | null;
  email: string;
  normalizedEmail: string;
  fullName: string;
  status: IiAdminStatus;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  roles: Array<{ id: string; key: string; name: string }>;
  permissions: PermissionKey[];
};

export type RoleWithPermissions = {
  id: string;
  key: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: PermissionKey[];
};

let dbSeedDone = false;

export async function ensureRbacSeeded(txOrDb?: IiTxOrDb | null): Promise<void> {
  const db = txOrDb ?? (await getIiDb());
  if (!db) {
    getIiMemoryStore();
    return;
  }
  if (dbSeedDone && !txOrDb) return;

  for (const perm of PERMISSION_CATALOG) {
    await db
      .insert(iiAdminPermissions)
      .values({
        key: perm.key,
        module: perm.module,
        description: perm.description,
      })
      .onConflictDoUpdate({
        target: iiAdminPermissions.key,
        set: { module: perm.module, description: perm.description },
      });
  }

  for (const role of DEFAULT_ROLES) {
    await db
      .insert(iiAdminRoles)
      .values({
        key: role.key,
        name: role.name,
        description: role.description,
        isSystem: true,
      })
      .onConflictDoUpdate({
        target: iiAdminRoles.key,
        set: { name: role.name, description: role.description },
      });
  }

  const allPermissions = await db.select().from(iiAdminPermissions);
  const allRoles = await db.select().from(iiAdminRoles);
  const permByKey = new Map(allPermissions.map(p => [p.key, p.id]));
  const roleByKey = new Map(allRoles.map(r => [r.key, r.id]));

  for (const roleDef of DEFAULT_ROLES) {
    const roleId = roleByKey.get(roleDef.key);
    if (!roleId) continue;
    for (const permKey of roleDef.permissions) {
      const permId = permByKey.get(permKey);
      if (!permId) continue;
      await db
        .insert(iiAdminRolePermissions)
        .values({ roleId, permissionId: permId })
        .onConflictDoNothing();
    }
  }

  dbSeedDone = true;
}

function hydrateMemoryProfile(profile: IiAdminProfile): AdminProfileWithRoles {
  const store = getIiMemoryStore();
  const userRoleIds = store.userRoles
    .filter(ur => ur.adminProfileId === profile.id)
    .map(ur => ur.roleId);
  const roles = store.roles
    .filter(r => userRoleIds.includes(r.id))
    .map(r => ({ id: r.id, key: r.key, name: r.name }));

  const permIdSet = new Set(
    store.rolePermissions
      .filter(rp => userRoleIds.includes(rp.roleId))
      .map(rp => rp.permissionId),
  );
  const permissions = store.permissions
    .filter(p => permIdSet.has(p.id))
    .map(p => p.key as PermissionKey);

  return {
    id: profile.id,
    authUserId: profile.authUserId,
    legacyUserId: profile.legacyUserId,
    email: profile.email,
    normalizedEmail: profile.normalizedEmail,
    fullName: profile.fullName,
    status: profile.status,
    lastLoginAt: profile.lastLoginAt,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
    roles,
    permissions,
  };
}

async function hydrateDbProfiles(
  db: IiTxOrDb,
  profiles: IiAdminProfile[],
): Promise<AdminProfileWithRoles[]> {
  if (!profiles.length) return [];
  const profileIds = profiles.map(p => p.id);

  const userRoleRows = await db
    .select({
      adminProfileId: iiAdminUserRoles.adminProfileId,
      roleId: iiAdminRoles.id,
      roleKey: iiAdminRoles.key,
      roleName: iiAdminRoles.name,
    })
    .from(iiAdminUserRoles)
    .innerJoin(iiAdminRoles, eq(iiAdminUserRoles.roleId, iiAdminRoles.id))
    .where(inArray(iiAdminUserRoles.adminProfileId, profileIds));

  const roleIds = Array.from(new Set(userRoleRows.map(r => r.roleId)));
  const rolePermRows = roleIds.length
    ? await db
        .select({
          roleId: iiAdminRolePermissions.roleId,
          permKey: iiAdminPermissions.key,
        })
        .from(iiAdminRolePermissions)
        .innerJoin(
          iiAdminPermissions,
          eq(iiAdminRolePermissions.permissionId, iiAdminPermissions.id),
        )
        .where(inArray(iiAdminRolePermissions.roleId, roleIds))
    : [];

  const permsByRole = new Map<string, Set<PermissionKey>>();
  for (const row of rolePermRows) {
    const existing = permsByRole.get(row.roleId) ?? new Set<PermissionKey>();
    existing.add(row.permKey as PermissionKey);
    permsByRole.set(row.roleId, existing);
  }

  return profiles.map(profile => {
    const assigned = userRoleRows.filter(r => r.adminProfileId === profile.id);
    const permSet = new Set<PermissionKey>();
    for (const r of assigned) {
      for (const p of permsByRole.get(r.roleId) ?? []) {
        permSet.add(p);
      }
    }
    return {
      id: profile.id,
      authUserId: profile.authUserId,
      legacyUserId: profile.legacyUserId,
      email: profile.email,
      normalizedEmail: profile.normalizedEmail,
      fullName: profile.fullName,
      status: profile.status,
      lastLoginAt: profile.lastLoginAt,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      roles: assigned.map(r => ({
        id: r.roleId,
        key: r.roleKey,
        name: r.roleName,
      })),
      permissions: Array.from(permSet),
    };
  });
}

export async function listRolesWithPermissions(): Promise<RoleWithPermissions[]> {
  await ensureRbacSeeded();
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    return store.roles.map(role => {
      const permIds = new Set(
        store.rolePermissions
          .filter(rp => rp.roleId === role.id)
          .map(rp => rp.permissionId),
      );
      return {
        id: role.id,
        key: role.key,
        name: role.name,
        description: role.description,
        isSystem: role.isSystem,
        permissions: store.permissions
          .filter(p => permIds.has(p.id))
          .map(p => p.key as PermissionKey),
      };
    });
  }

  const roles = await db.select().from(iiAdminRoles).orderBy(asc(iiAdminRoles.name));
  const mappings = await db
    .select({
      roleId: iiAdminRolePermissions.roleId,
      permKey: iiAdminPermissions.key,
    })
    .from(iiAdminRolePermissions)
    .innerJoin(
      iiAdminPermissions,
      eq(iiAdminRolePermissions.permissionId, iiAdminPermissions.id),
    );

  return roles.map(role => ({
    id: role.id,
    key: role.key,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissions: mappings
      .filter(m => m.roleId === role.id)
      .map(m => m.permKey as PermissionKey),
  }));
}

export async function listAdminProfiles(): Promise<AdminProfileWithRoles[]> {
  await ensureRbacSeeded();
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    return [...store.profiles]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map(hydrateMemoryProfile);
  }

  const profiles = await db
    .select()
    .from(iiAdminProfiles)
    .orderBy(desc(iiAdminProfiles.createdAt));
  return hydrateDbProfiles(db, profiles);
}

export async function findOrBridgeAdminProfile(input: {
  authUserId?: string | null;
  legacyUserId?: number | null;
  email?: string | null;
  fullName?: string | null;
  allowLegacyBridge: boolean;
  correlationId?: string;
}): Promise<AdminProfileWithRoles | null> {
  await ensureRbacSeeded();
  const normalized = input.email ? normalizeEmail(input.email) : "";
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    let profile =
      (input.authUserId
        ? store.profiles.find(p => p.authUserId === input.authUserId)
        : undefined) ||
      (input.legacyUserId != null
        ? store.profiles.find(p => p.legacyUserId === input.legacyUserId)
        : undefined) ||
      (normalized
        ? store.profiles.find(p => p.normalizedEmail === normalized)
        : undefined);

    if (!profile && input.allowLegacyBridge && normalized) {
      const now = new Date();
      profile = {
        id: crypto.randomUUID(),
        authUserId: input.authUserId ?? null,
        legacyUserId: input.legacyUserId ?? null,
        email: input.email!.trim(),
        normalizedEmail: normalized,
        fullName: (input.fullName || input.email || "Administrator").trim(),
        status: "active",
        lastLoginAt: now,
        createdAt: now,
        updatedAt: now,
        createdBy: null,
        updatedBy: null,
      };
      store.profiles.push(profile);

      const superRole = store.roles.find(r => r.key === ROLE_KEYS.SUPER_ADMIN);
      if (superRole) {
        store.userRoles.push({
          adminProfileId: profile.id,
          roleId: superRole.id,
          assignedBy: null,
          assignedAt: now,
        });
      }

      await recordAuditEvent(null, {
        actorAdminId: profile.id,
        actorEmailSnapshot: profile.email,
        action: "admin.legacy_bridged",
        entityType: "admin_profile",
        entityId: profile.id,
        correlationId: input.correlationId,
        summary: {
          legacyUserId: profile.legacyUserId,
          assignedRole: ROLE_KEYS.SUPER_ADMIN,
        },
      });
    } else if (profile) {
      if (input.authUserId && !profile.authUserId) {
        profile.authUserId = input.authUserId;
      }
      if (input.legacyUserId != null && profile.legacyUserId == null) {
        profile.legacyUserId = input.legacyUserId;
      }
      if (input.fullName?.trim() && !profile.fullName) {
        profile.fullName = input.fullName.trim();
      }
    }

    return profile ? hydrateMemoryProfile(profile) : null;
  }

  let found: IiAdminProfile | undefined;
  if (input.authUserId) {
    const rows = await db
      .select()
      .from(iiAdminProfiles)
      .where(eq(iiAdminProfiles.authUserId, input.authUserId))
      .limit(1);
    found = rows[0];
  }
  if (!found && input.legacyUserId != null) {
    const rows = await db
      .select()
      .from(iiAdminProfiles)
      .where(eq(iiAdminProfiles.legacyUserId, input.legacyUserId))
      .limit(1);
    found = rows[0];
  }
  if (!found && normalized) {
    const rows = await db
      .select()
      .from(iiAdminProfiles)
      .where(eq(iiAdminProfiles.normalizedEmail, normalized))
      .limit(1);
    found = rows[0];
  }

  if (!found && input.allowLegacyBridge && normalized) {
    found = await withTransaction(async tx => {
      if (!tx) return undefined;
      await ensureRbacSeeded(tx);
      const [created] = await tx
        .insert(iiAdminProfiles)
        .values({
          authUserId: input.authUserId ?? null,
          legacyUserId: input.legacyUserId ?? null,
          email: input.email!.trim(),
          normalizedEmail: normalized,
          fullName: (input.fullName || input.email || "Administrator").trim(),
          status: "active",
          lastLoginAt: new Date(),
        })
        .onConflictDoUpdate({
          target: iiAdminProfiles.normalizedEmail,
          set: {
            legacyUserId: input.legacyUserId ?? undefined,
            updatedAt: new Date(),
          },
        })
        .returning();

      const existingRoles = await tx
        .select()
        .from(iiAdminUserRoles)
        .where(eq(iiAdminUserRoles.adminProfileId, created.id))
        .limit(1);

      if (!existingRoles.length) {
        const [superRole] = await tx
          .select()
          .from(iiAdminRoles)
          .where(eq(iiAdminRoles.key, ROLE_KEYS.SUPER_ADMIN))
          .limit(1);

        if (superRole) {
          await tx
            .insert(iiAdminUserRoles)
            .values({
              adminProfileId: created.id,
              roleId: superRole.id,
              assignedBy: null,
            })
            .onConflictDoNothing();
        }
      }

      await recordAuditEvent(tx, {
        actorAdminId: created.id,
        actorEmailSnapshot: created.email,
        action: "admin.legacy_bridged",
        entityType: "admin_profile",
        entityId: created.id,
        correlationId: input.correlationId,
        summary: {
          legacyUserId: created.legacyUserId,
          assignedRole: ROLE_KEYS.SUPER_ADMIN,
        },
      });

      return created;
    });
  } else if (found) {
    const patch: Partial<typeof iiAdminProfiles.$inferInsert> = {};
    if (input.authUserId && !found.authUserId) patch.authUserId = input.authUserId;
    if (input.legacyUserId != null && found.legacyUserId == null) {
      patch.legacyUserId = input.legacyUserId;
    }
    if (Object.keys(patch).length > 0) {
      patch.updatedAt = new Date();
      const [updated] = await db
        .update(iiAdminProfiles)
        .set(patch)
        .where(eq(iiAdminProfiles.id, found.id))
        .returning();
      found = updated;
    }
  }

  if (!found) return null;
  const [hydrated] = await hydrateDbProfiles(db, [found]);
  return hydrated ?? null;
}

export async function getAdminProfileById(
  profileId: string,
): Promise<AdminProfileWithRoles | null> {
  await ensureRbacSeeded();
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    const profile = store.profiles.find(p => p.id === profileId);
    return profile ? hydrateMemoryProfile(profile) : null;
  }

  const [profile] = await db
    .select()
    .from(iiAdminProfiles)
    .where(eq(iiAdminProfiles.id, profileId))
    .limit(1);
  if (!profile) return null;
  const [hydrated] = await hydrateDbProfiles(db, [profile]);
  return hydrated ?? null;
}

export async function countActiveSuperAdmins(): Promise<number> {
  const profiles = await listAdminProfiles();
  return profiles.filter(
    p =>
      p.status === "active" &&
      p.roles.some(r => r.key === ROLE_KEYS.SUPER_ADMIN),
  ).length;
}

export async function replaceAdminRolesInStore(input: {
  targetProfileId: string;
  roleRows: IiAdminRole[];
  assignedById: string;
  actorEmail: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<AdminProfileWithRoles | null> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    const profile = store.profiles.find(p => p.id === input.targetProfileId);
    if (!profile) return null;

    const previousRoleIds = store.userRoles
      .filter(ur => ur.adminProfileId === profile.id)
      .map(ur => ur.roleId);
    const previousRoleKeys = store.roles
      .filter(r => previousRoleIds.includes(r.id))
      .map(r => r.key);

    store.userRoles = store.userRoles.filter(
      ur => ur.adminProfileId !== profile.id,
    );
    const now = new Date();
    for (const role of input.roleRows) {
      store.userRoles.push({
        adminProfileId: profile.id,
        roleId: role.id,
        assignedBy: input.assignedById,
        assignedAt: now,
      });
    }
    profile.updatedAt = now;
    profile.updatedBy = input.assignedById;

    await recordAuditEvent(null, {
      actorAdminId: input.assignedById,
      actorEmailSnapshot: input.actorEmail,
      action: "admin.roles_updated",
      entityType: "admin_profile",
      entityId: profile.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        targetEmail: profile.email,
        previousRoles: previousRoleKeys,
        nextRoles: input.roleRows.map(r => r.key),
      },
    });

    return hydrateMemoryProfile(profile);
  }

  return withTransaction(async tx => {
    if (!tx) return null;
    const prevRows = await tx
      .select({ key: iiAdminRoles.key })
      .from(iiAdminUserRoles)
      .innerJoin(iiAdminRoles, eq(iiAdminUserRoles.roleId, iiAdminRoles.id))
      .where(eq(iiAdminUserRoles.adminProfileId, input.targetProfileId));

    await tx
      .delete(iiAdminUserRoles)
      .where(eq(iiAdminUserRoles.adminProfileId, input.targetProfileId));

    for (const role of input.roleRows) {
      await tx.insert(iiAdminUserRoles).values({
        adminProfileId: input.targetProfileId,
        roleId: role.id,
        assignedBy: input.assignedById,
      });
    }

    const [updatedProfile] = await tx
      .update(iiAdminProfiles)
      .set({ updatedAt: new Date(), updatedBy: input.assignedById })
      .where(eq(iiAdminProfiles.id, input.targetProfileId))
      .returning();

    if (!updatedProfile) return null;

    await recordAuditEvent(tx, {
      actorAdminId: input.assignedById,
      actorEmailSnapshot: input.actorEmail,
      action: "admin.roles_updated",
      entityType: "admin_profile",
      entityId: updatedProfile.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        targetEmail: updatedProfile.email,
        previousRoles: prevRows.map(r => r.key),
        nextRoles: input.roleRows.map(r => r.key),
      },
    });

    const [hydrated] = await hydrateDbProfiles(tx, [updatedProfile]);
    return hydrated ?? null;
  });
}

export async function updateAdminStatusInStore(input: {
  targetProfileId: string;
  status: IiAdminStatus;
  updatedById: string;
  actorEmail: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<AdminProfileWithRoles | null> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    const profile = store.profiles.find(p => p.id === input.targetProfileId);
    if (!profile) return null;
    const previousStatus = profile.status;
    profile.status = input.status;
    profile.updatedAt = new Date();
    profile.updatedBy = input.updatedById;

    await recordAuditEvent(null, {
      actorAdminId: input.updatedById,
      actorEmailSnapshot: input.actorEmail,
      action: "admin.status_updated",
      entityType: "admin_profile",
      entityId: profile.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        targetEmail: profile.email,
        previousStatus,
        nextStatus: input.status,
      },
    });

    return hydrateMemoryProfile(profile);
  }

  return withTransaction(async tx => {
    if (!tx) return null;
    const [existing] = await tx
      .select()
      .from(iiAdminProfiles)
      .where(eq(iiAdminProfiles.id, input.targetProfileId))
      .limit(1);
    if (!existing) return null;

    const [updated] = await tx
      .update(iiAdminProfiles)
      .set({
        status: input.status,
        updatedAt: new Date(),
        updatedBy: input.updatedById,
      })
      .where(eq(iiAdminProfiles.id, input.targetProfileId))
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.updatedById,
      actorEmailSnapshot: input.actorEmail,
      action: "admin.status_updated",
      entityType: "admin_profile",
      entityId: updated.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        targetEmail: updated.email,
        previousStatus: existing.status,
        nextStatus: input.status,
      },
    });

    const [hydrated] = await hydrateDbProfiles(tx, [updated]);
    return hydrated ?? null;
  });
}

export async function createInvitationInStore(input: {
  email: string;
  tokenHash: string;
  roleIds: string[];
  roleKeys: string[];
  expiresAt: Date;
  createdById: string;
  actorEmail: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiAdminInvitation> {
  const normalized = normalizeEmail(input.email);
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    const row: IiAdminInvitation = {
      id: crypto.randomUUID(),
      email: input.email.trim(),
      normalizedEmail: normalized,
      tokenHash: input.tokenHash,
      roleIds: input.roleIds,
      expiresAt: input.expiresAt,
      acceptedAt: null,
      revokedAt: null,
      createdBy: input.createdById,
      createdAt: new Date(),
    };
    store.invitations.unshift(row);

    await recordAuditEvent(null, {
      actorAdminId: input.createdById,
      actorEmailSnapshot: input.actorEmail,
      action: "admin.invite_created",
      entityType: "admin_invitation",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        inviteeEmail: normalized,
        roleKeys: input.roleKeys,
        expiresAt: input.expiresAt.toISOString(),
      },
    });

    return row;
  }

  return withTransaction(async tx => {
    if (!tx) {
      throw new Error("Transaction unavailable");
    }
    const [row] = await tx
      .insert(iiAdminInvitations)
      .values({
        email: input.email.trim(),
        normalizedEmail: normalized,
        tokenHash: input.tokenHash,
        roleIds: input.roleIds,
        expiresAt: input.expiresAt,
        createdBy: input.createdById,
      })
      .returning();

    await recordAuditEvent(tx, {
      actorAdminId: input.createdById,
      actorEmailSnapshot: input.actorEmail,
      action: "admin.invite_created",
      entityType: "admin_invitation",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        inviteeEmail: normalized,
        roleKeys: input.roleKeys,
        expiresAt: input.expiresAt.toISOString(),
      },
    });

    return row;
  });
}

export async function listInvitationsFromStore(): Promise<IiAdminInvitation[]> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    return [...store.invitations].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }
  return db
    .select()
    .from(iiAdminInvitations)
    .orderBy(desc(iiAdminInvitations.createdAt));
}

export async function revokeInvitationInStore(input: {
  invitationId: string;
  revokedById: string;
  actorEmail: string;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<IiAdminInvitation | null> {
  const db = await getIiDb();
  if (!db) {
    const store = getIiMemoryStore();
    const row = store.invitations.find(i => i.id === input.invitationId);
    if (!row || row.acceptedAt || row.revokedAt) return null;
    row.revokedAt = new Date();
    await recordAuditEvent(null, {
      actorAdminId: input.revokedById,
      actorEmailSnapshot: input.actorEmail,
      action: "admin.invite_revoked",
      entityType: "admin_invitation",
      entityId: row.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { inviteeEmail: row.normalizedEmail },
    });
    return row;
  }

  return withTransaction(async tx => {
    if (!tx) return null;
    const [updated] = await tx
      .update(iiAdminInvitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(iiAdminInvitations.id, input.invitationId),
          isNull(iiAdminInvitations.acceptedAt),
          isNull(iiAdminInvitations.revokedAt),
        ),
      )
      .returning();

    if (!updated) return null;
    await recordAuditEvent(tx, {
      actorAdminId: input.revokedById,
      actorEmailSnapshot: input.actorEmail,
      action: "admin.invite_revoked",
      entityType: "admin_invitation",
      entityId: updated.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: { inviteeEmail: updated.normalizedEmail },
    });
    return updated;
  });
}

export async function acceptInvitationAtomicallyInStore(input: {
  tokenHash: string;
  email: string;
  fullName: string;
  authUserId?: string | null;
  legacyUserId?: number | null;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<AdminProfileWithRoles | null> {
  const normalized = normalizeEmail(input.email);
  const now = new Date();
  const db = await getIiDb();

  if (!db) {
    const store = getIiMemoryStore();
    const invite = store.invitations.find(
      i =>
        i.tokenHash === input.tokenHash &&
        i.acceptedAt === null &&
        i.revokedAt === null &&
        i.expiresAt.getTime() > now.getTime(),
    );
    if (!invite || invite.normalizedEmail !== normalized) return null;

    invite.acceptedAt = now;
    let profile = store.profiles.find(p => p.normalizedEmail === normalized);
    if (!profile) {
      profile = {
        id: crypto.randomUUID(),
        authUserId: input.authUserId ?? null,
        legacyUserId: input.legacyUserId ?? null,
        email: input.email.trim(),
        normalizedEmail: normalized,
        fullName: input.fullName.trim(),
        status: "active",
        lastLoginAt: now,
        createdAt: now,
        updatedAt: now,
        createdBy: invite.createdBy,
        updatedBy: invite.createdBy,
      };
      store.profiles.push(profile);
    } else {
      profile.status = "active";
      profile.fullName = input.fullName.trim() || profile.fullName;
      if (input.authUserId && !profile.authUserId) profile.authUserId = input.authUserId;
      if (input.legacyUserId != null && profile.legacyUserId == null) {
        profile.legacyUserId = input.legacyUserId;
      }
      profile.updatedAt = now;
    }

    for (const roleId of invite.roleIds) {
      if (
        !store.userRoles.some(
          ur => ur.adminProfileId === profile!.id && ur.roleId === roleId,
        )
      ) {
        store.userRoles.push({
          adminProfileId: profile.id,
          roleId,
          assignedBy: invite.createdBy,
          assignedAt: now,
        });
      }
    }

    await recordAuditEvent(null, {
      actorAdminId: profile.id,
      actorEmailSnapshot: profile.email,
      action: "admin.invite_accepted",
      entityType: "admin_invitation",
      entityId: invite.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        profileId: profile.id,
        assignedRoleCount: invite.roleIds.length,
      },
    });

    return hydrateMemoryProfile(profile);
  }

  return withTransaction(async tx => {
    if (!tx) return null;
    await ensureRbacSeeded(tx);
    const [claimed] = await tx
      .update(iiAdminInvitations)
      .set({ acceptedAt: now })
      .where(
        and(
          eq(iiAdminInvitations.tokenHash, input.tokenHash),
          eq(iiAdminInvitations.normalizedEmail, normalized),
          isNull(iiAdminInvitations.acceptedAt),
          isNull(iiAdminInvitations.revokedAt),
          gt(iiAdminInvitations.expiresAt, now),
        ),
      )
      .returning();

    if (!claimed) return null;

    const [profile] = await tx
      .insert(iiAdminProfiles)
      .values({
        authUserId: input.authUserId ?? null,
        legacyUserId: input.legacyUserId ?? null,
        email: input.email.trim(),
        normalizedEmail: normalized,
        fullName: input.fullName.trim(),
        status: "active",
        lastLoginAt: now,
        createdBy: claimed.createdBy,
        updatedBy: claimed.createdBy,
      })
      .onConflictDoUpdate({
        target: iiAdminProfiles.normalizedEmail,
        set: {
          status: "active",
          fullName: input.fullName.trim(),
          authUserId: sql`COALESCE(${iiAdminProfiles.authUserId}, ${input.authUserId ?? null})`,
          legacyUserId: sql`COALESCE(${iiAdminProfiles.legacyUserId}, ${input.legacyUserId ?? null})`,
          updatedAt: now,
        },
      })
      .returning();

    for (const roleId of claimed.roleIds) {
      await tx
        .insert(iiAdminUserRoles)
        .values({
          adminProfileId: profile.id,
          roleId,
          assignedBy: claimed.createdBy,
        })
        .onConflictDoNothing();
    }

    await recordAuditEvent(tx, {
      actorAdminId: profile.id,
      actorEmailSnapshot: profile.email,
      action: "admin.invite_accepted",
      entityType: "admin_invitation",
      entityId: claimed.id,
      correlationId: input.correlationId,
      ipHash: input.ipHash,
      summary: {
        profileId: profile.id,
        assignedRoleCount: claimed.roleIds.length,
      },
    });

    const [hydrated] = await hydrateDbProfiles(tx, [profile]);
    return hydrated ?? null;
  });
}
