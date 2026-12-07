import crypto from "node:crypto";
import { buildAppUrl } from "../../shared/config/env";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors";
import {
  normalizeEmail,
  normalizedEmailSchema,
} from "../../shared/validation";
import {
  ROLE_KEYS,
  type AdminSessionContext,
} from "./permissions";
import {
  acceptInvitationAtomicallyInStore,
  countActiveSuperAdmins,
  createInvitationInStore,
  ensureRbacSeeded,
  getAdminProfileById,
  listAdminProfiles,
  listInvitationsFromStore,
  listRolesWithPermissions,
  replaceAdminRolesInStore,
  revokeInvitationInStore,
  updateAdminStatusInStore,
  type AdminProfileWithRoles,
  type RoleWithPermissions,
} from "./repository";

function hashInvitationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export async function getRbacOverview(): Promise<{
  roles: RoleWithPermissions[];
  admins: AdminProfileWithRoles[];
  invitations: Awaited<ReturnType<typeof listInvitationsFromStore>>;
}> {
  await ensureRbacSeeded();
  const [roles, admins, invitations] = await Promise.all([
    listRolesWithPermissions(),
    listAdminProfiles(),
    listInvitationsFromStore(),
  ]);
  return { roles, admins, invitations };
}

export async function assignAdminRoles(input: {
  actor: AdminSessionContext;
  targetProfileId: string;
  roleKeys: string[];
  correlationId?: string;
  ipHash?: string | null;
}): Promise<AdminProfileWithRoles> {
  const uniqueKeys = Array.from(
    new Set(input.roleKeys.map(k => k.trim()).filter(Boolean)),
  );
  if (uniqueKeys.length === 0) {
    throw new ValidationError("Select at least one role for an administrator.");
  }

  const target = await getAdminProfileById(input.targetProfileId);
  if (!target) {
    throw new NotFoundError("Administrator profile not found.");
  }

  const rolesCatalog = await listRolesWithPermissions();
  const matchingRoles = rolesCatalog.filter(r => uniqueKeys.includes(r.key));
  if (matchingRoles.length !== uniqueKeys.length) {
    throw new ValidationError("One or more specified roles do not exist.");
  }

  const currentlySuperAdmin = target.roles.some(
    r => r.key === ROLE_KEYS.SUPER_ADMIN,
  );
  const keepsSuperAdmin = uniqueKeys.includes(ROLE_KEYS.SUPER_ADMIN);
  if (currentlySuperAdmin && !keepsSuperAdmin && target.status === "active") {
    const superAdminCount = await countActiveSuperAdmins();
    if (superAdminCount <= 1) {
      throw new ConflictError(
        "At least one active Super Administrator is required.",
      );
    }
  }

  const updated = await replaceAdminRolesInStore({
    targetProfileId: target.id,
    roleRows: matchingRoles.map(r => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      createdAt: new Date(),
      updatedAt: new Date(),
    })),
    assignedById: input.actor.profileId,
    actorEmail: input.actor.email,
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  if (!updated) {
    throw new NotFoundError("Administrator profile not found.");
  }
  return updated;
}

export async function updateAdminStatus(input: {
  actor: AdminSessionContext;
  targetProfileId: string;
  status: "active" | "suspended";
  correlationId?: string;
  ipHash?: string | null;
}): Promise<AdminProfileWithRoles> {
  if (input.actor.profileId === input.targetProfileId && input.status === "suspended") {
    throw new ValidationError("You cannot suspend your own active administrator session.");
  }

  const target = await getAdminProfileById(input.targetProfileId);
  if (!target) {
    throw new NotFoundError("Administrator profile not found.");
  }

  if (
    input.status === "suspended" &&
    target.status === "active" &&
    target.roles.some(r => r.key === ROLE_KEYS.SUPER_ADMIN)
  ) {
    const superAdminCount = await countActiveSuperAdmins();
    if (superAdminCount <= 1) {
      throw new ConflictError(
        "At least one active Super Administrator must remain active.",
      );
    }
  }

  const updated = await updateAdminStatusInStore({
    targetProfileId: target.id,
    status: input.status,
    updatedById: input.actor.profileId,
    actorEmail: input.actor.email,
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  if (!updated) {
    throw new NotFoundError("Administrator profile not found.");
  }
  return updated;
}

export async function createScopedAdminInvite(input: {
  actor: AdminSessionContext;
  email: string;
  roleKeys: string[];
  expiresInHours?: number;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<{
  invitation: Awaited<ReturnType<typeof createInvitationInStore>>;
  inviteUrl: string;
}> {
  const email = normalizedEmailSchema.parse(input.email);
  const uniqueKeys = Array.from(
    new Set(input.roleKeys.map(k => k.trim()).filter(Boolean)),
  );
  if (uniqueKeys.length === 0) {
    throw new ValidationError("Select at least one role for the invitee.");
  }

  const rolesCatalog = await listRolesWithPermissions();
  const matchedRoles = rolesCatalog.filter(r => uniqueKeys.includes(r.key));
  if (matchedRoles.length !== uniqueKeys.length) {
    throw new ValidationError("One or more specified roles do not exist.");
  }

  const hours = Math.max(1, Math.min(168, input.expiresInHours ?? 24));
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashInvitationToken(rawToken);
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

  const invitation = await createInvitationInStore({
    email,
    tokenHash,
    roleIds: matchedRoles.map(r => r.id),
    roleKeys: matchedRoles.map(r => r.key),
    expiresAt,
    createdById: input.actor.profileId,
    actorEmail: input.actor.email,
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  return {
    invitation,
    inviteUrl: buildAppUrl(`/auth?ii_invite=${encodeURIComponent(rawToken)}`),
  };
}

export async function revokeScopedAdminInvite(input: {
  actor: AdminSessionContext;
  invitationId: string;
  correlationId?: string;
  ipHash?: string | null;
}) {
  const revoked = await revokeInvitationInStore({
    invitationId: input.invitationId,
    revokedById: input.actor.profileId,
    actorEmail: input.actor.email,
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });
  if (!revoked) {
    throw new NotFoundError("Active invitation not found or already redeemed.");
  }
  return revoked;
}

export async function acceptScopedAdminInvite(input: {
  rawToken: string;
  email: string;
  fullName: string;
  authUserId?: string | null;
  legacyUserId?: number | null;
  correlationId?: string;
  ipHash?: string | null;
}): Promise<AdminProfileWithRoles> {
  const trimmedToken = input.rawToken.trim();
  if (!trimmedToken) {
    throw new ValidationError("Invitation token is required.");
  }
  const email = normalizedEmailSchema.parse(normalizeEmail(input.email));
  const fullName = input.fullName.trim();
  if (!fullName) {
    throw new ValidationError("Full name is required.");
  }

  const profile = await acceptInvitationAtomicallyInStore({
    tokenHash: hashInvitationToken(trimmedToken),
    email,
    fullName,
    authUserId: input.authUserId ?? null,
    legacyUserId: input.legacyUserId ?? null,
    correlationId: input.correlationId,
    ipHash: input.ipHash,
  });

  if (!profile) {
    throw new ConflictError(
      "This administrator invitation is invalid, expired, revoked, or belongs to a different email address.",
    );
  }

  return profile;
}
