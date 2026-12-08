import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@server/local-auth";
import { PERMISSIONS } from "@modules/administration/permissions";
import {
  getCohortFormBuilderState,
  saveCohortFormConfiguration,
} from "@modules/registrations/service";
import { requirePermission } from "@src/shared/auth/session";
import {
  PermissionDeniedError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ cohortId: string }> },
) {
  try {
    await requirePermission(PERMISSIONS.COHORTS_READ);
    const { cohortId } = await context.params;
    const state = await getCohortFormBuilderState(cohortId);
    return NextResponse.json({ ok: true, ...state });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

async function handleSave(
  request: Request,
  context: { params: Promise<{ cohortId: string }> },
) {
  const correlationId = createCorrelationId();
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const actor = await requirePermission(PERMISSIONS.COHORTS_UPDATE);
    const { cohortId } = await context.params;
    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      throw new ValidationError("Invalid registration form payload.");
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const state = await saveCohortFormConfiguration({
      actor,
      cohortId,
      payload: rawBody,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true, ...state });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "registrations",
      action: "admin_cohort_form.save_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export const POST = handleSave;
export const PATCH = handleSave;
