import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest } from "@server/local-auth";
import {
  hasPermission,
  PERMISSIONS,
} from "@modules/administration/permissions";
import {
  assignAdminRoles,
  createScopedAdminInvite,
  getRbacOverview,
  revokeScopedAdminInvite,
  updateAdminStatus,
} from "@modules/administration/service";
import {
  requireAdminSession,
  requirePermission,
} from "@src/shared/auth/session";
import {
  PermissionDeniedError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

const patchRbacSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("assign_roles"),
    targetProfileId: z.string().uuid(),
    roleKeys: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    action: z.literal("update_status"),
    targetProfileId: z.string().uuid(),
    status: z.enum(["active", "suspended"]),
  }),
]);

const postRbacSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_invite"),
    email: z.string().email(),
    roleKeys: z.array(z.string().min(1)).min(1),
    expiresInHours: z.number().int().min(1).max(168).optional(),
  }),
  z.object({
    action: z.literal("revoke_invite"),
    invitationId: z.string().uuid(),
  }),
]);

export async function GET() {
  try {
    const actor = await requireAdminSession();
    const canManageAdmins = hasPermission(
      actor.permissions,
      PERMISSIONS.ADMINS_MANAGE,
    );
    const canReadAudit = hasPermission(
      actor.permissions,
      PERMISSIONS.AUDIT_READ,
    );
    const overview = await getRbacOverview();

    return NextResponse.json({
      ok: true,
      me: actor,
      canManageAdmins,
      canReadAudit,
      roles: overview.roles,
      admins: canManageAdmins ? overview.admins : [],
      invitations: canManageAdmins ? overview.invitations : [],
    });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function PATCH(request: Request) {
  const correlationId = createCorrelationId();
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const actor = await requirePermission(PERMISSIONS.ADMINS_MANAGE);
    const rawBody = await request.json().catch(() => null);
    const parsed = patchRbacSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message || "Invalid RBAC update payload.",
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    if (parsed.data.action === "assign_roles") {
      const profile = await assignAdminRoles({
        actor,
        targetProfileId: parsed.data.targetProfileId,
        roleKeys: parsed.data.roleKeys,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, profile });
    }

    const profile = await updateAdminStatus({
      actor,
      targetProfileId: parsed.data.targetProfileId,
      status: parsed.data.status,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true, profile });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "administration",
      action: "rbac.patch_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function POST(request: Request) {
  const correlationId = createCorrelationId();
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const actor = await requirePermission(PERMISSIONS.ADMINS_MANAGE);
    const rawBody = await request.json().catch(() => null);
    const parsed = postRbacSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message || "Invalid RBAC invite payload.",
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    if (parsed.data.action === "create_invite") {
      const result = await createScopedAdminInvite({
        actor,
        email: parsed.data.email,
        roleKeys: parsed.data.roleKeys,
        expiresInHours: parsed.data.expiresInHours,
        correlationId,
        ipHash,
      });
      return NextResponse.json({
        ok: true,
        invitation: result.invitation,
        inviteUrl: result.inviteUrl,
      });
    }

    const invitation = await revokeScopedAdminInvite({
      actor,
      invitationId: parsed.data.invitationId,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true, invitation });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "administration",
      action: "rbac.post_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
