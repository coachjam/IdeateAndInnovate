import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest } from "@server/local-auth";
import { PERMISSIONS } from "@modules/administration/permissions";
import {
  createAttendanceSession,
  getAdminAttendanceMonitor,
  recordAdminAttendanceOverride,
  updateAttendanceSession,
  updateCohortAttendancePolicy,
} from "@modules/attendance/service";
import { requirePermission } from "@src/shared/auth/session";
import {
  PermissionDeniedError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

const postAttendanceSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_session"),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("update_session"),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("update_policy"),
    payload: z.record(z.string(), z.unknown()),
  }),
]);

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.ATTENDANCE_READ);
    const url = new URL(request.url);
    const cohortId = url.searchParams.get("cohortId") || undefined;
    const monitor = await getAdminAttendanceMonitor(cohortId);
    return NextResponse.json({ ok: true, ...monitor });
  } catch (error) {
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
    const actor = await requirePermission(PERMISSIONS.ATTENDANCE_MANAGE);
    const rawBody = await request.json().catch(() => null);
    const parsed = postAttendanceSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message || "Invalid attendance management payload.",
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const data = parsed.data;

    if (data.action === "create_session") {
      const session = await createAttendanceSession({
        actor,
        payload: data.payload,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, session }, { status: 201 });
    }

    if (data.action === "update_session") {
      const session = await updateAttendanceSession({
        actor,
        payload: data.payload,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, session });
    }

    const result = await updateCohortAttendancePolicy({
      actor,
      payload: data.payload,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "attendance",
      action: "attendance.admin_post_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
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
    const actor = await requirePermission(PERMISSIONS.ATTENDANCE_OVERRIDE);
    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      throw new ValidationError("Invalid attendance override payload.");
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const record = await recordAdminAttendanceOverride({
      actor,
      payload: rawBody,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true, record });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "attendance",
      action: "attendance.override_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
