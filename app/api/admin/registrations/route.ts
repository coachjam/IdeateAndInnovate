import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@server/local-auth";
import { PERMISSIONS } from "@modules/administration/permissions";
import {
  getRegistrationDetail,
  listRegistrationsPaginated,
  reviewRegistration,
} from "@modules/registrations/service";
import type { RegistrationStatus } from "@src/shared/db/schema/ii";
import { requirePermission } from "@src/shared/auth/session";
import {
  PermissionDeniedError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

const VALID_STATUSES = new Set<string>([
  "pending",
  "accepted",
  "rejected",
  "waitlisted",
  "withdrawn",
]);

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.REGISTRATIONS_READ);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();

    if (id) {
      const detail = await getRegistrationDetail(id);
      return NextResponse.json({ ok: true, detail });
    }

    const page = Number(searchParams.get("page") || "1");
    const pageSize = Number(searchParams.get("pageSize") || "20");
    const cohortId = searchParams.get("cohortId")?.trim() || "";
    const statusRaw = searchParams.get("status")?.trim() || "";
    const search = searchParams.get("search")?.trim() || "";

    const status = VALID_STATUSES.has(statusRaw)
      ? (statusRaw as RegistrationStatus)
      : "";

    const data = await listRegistrationsPaginated({
      page,
      pageSize,
      cohortId,
      status,
      search,
    });
    return NextResponse.json({ ok: true, ...data });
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
    const actor = await requirePermission(PERMISSIONS.REGISTRATIONS_REVIEW);
    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      throw new ValidationError("Invalid registration review payload.");
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const detail = await reviewRegistration({
      actor,
      payload: rawBody,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true, detail });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "registrations",
      action: "admin_registrations.review_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
