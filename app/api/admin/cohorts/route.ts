import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest } from "@server/local-auth";
import {
  hasPermission,
  PERMISSIONS,
} from "@modules/administration/permissions";
import {
  addCohortAnnouncement,
  addCohortFaq,
  createCohort,
  deleteCohortAnnouncement,
  deleteCohortFaq,
  listAdminCohorts,
  updateCohortAndConfig,
} from "@modules/cohorts/service";
import { triggerAutomaticCohortIssuanceIfReady } from "@modules/certificates/service";
import {
  requireAdminSession,
  requireAnyPermission,
  requirePermission,
} from "@src/shared/auth/session";
import {
  PermissionDeniedError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

const postCohortSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_cohort"),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("add_announcement"),
    cohortId: z.string().uuid(),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("delete_announcement"),
    announcementId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("add_faq"),
    cohortId: z.string().uuid(),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("delete_faq"),
    faqId: z.string().uuid(),
  }),
]);

const patchCohortSchema = z.object({
  cohortId: z.string().uuid(),
  cohortPatch: z.record(z.string(), z.unknown()).optional(),
  configPatch: z.record(z.string(), z.unknown()).optional(),
});

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.COHORTS_READ);
    const cohorts = await listAdminCohorts();
    return NextResponse.json({ ok: true, cohorts });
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
    const rawBody = await request.json().catch(() => null);
    const parsed = postCohortSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message || "Invalid cohort action payload.",
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const data = parsed.data;

    if (data.action === "create_cohort") {
      const actor = await requirePermission(PERMISSIONS.COHORTS_CREATE);
      if (
        data.payload.status !== undefined &&
        data.payload.status !== "draft" &&
        !hasPermission(actor.permissions, PERMISSIONS.COHORTS_PUBLISH)
      ) {
        throw new PermissionDeniedError(
          `Missing required permission: ${PERMISSIONS.COHORTS_PUBLISH}`,
        );
      }
      const detail = await createCohort({
        actor,
        payload: data.payload,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, cohort: detail }, { status: 201 });
    }

    const actor = await requirePermission(PERMISSIONS.COHORTS_UPDATE);

    if (data.action === "add_announcement") {
      const announcement = await addCohortAnnouncement({
        actor,
        cohortId: data.cohortId,
        payload: data.payload,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, announcement }, { status: 201 });
    }

    if (data.action === "delete_announcement") {
      await deleteCohortAnnouncement({
        actor,
        announcementId: data.announcementId,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "add_faq") {
      const faq = await addCohortFaq({
        actor,
        cohortId: data.cohortId,
        payload: data.payload,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, faq }, { status: 201 });
    }

    await deleteCohortFaq({
      actor,
      faqId: data.faqId,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "cohorts",
      action: "cohorts.post_failed",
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
    const rawBody = await request.json().catch(() => null);
    const parsed = patchCohortSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message || "Invalid cohort update payload.",
      );
    }

    const { cohortId, cohortPatch, configPatch } = parsed.data;
    const isStatusTransition =
      cohortPatch !== undefined && cohortPatch.status !== undefined;
    const hasNonStatusEdits =
      (cohortPatch !== undefined &&
        Object.keys(cohortPatch).some(k => k !== "status")) ||
      (configPatch !== undefined && Object.keys(configPatch).length > 0);

    let actor = await requireAdminSession();
    if (isStatusTransition) {
      actor = await requirePermission(PERMISSIONS.COHORTS_PUBLISH);
    }
    if (hasNonStatusEdits) {
      actor = await requireAnyPermission([
        PERMISSIONS.COHORTS_UPDATE,
        PERMISSIONS.COHORTS_PUBLISH,
      ]);
    } else if (!isStatusTransition) {
      actor = await requirePermission(PERMISSIONS.COHORTS_UPDATE);
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const detail = await updateCohortAndConfig({
      actor,
      cohortId,
      cohortPatch,
      configPatch,
      correlationId,
      ipHash,
    });
    if (cohortPatch?.status === "completed") {
      await triggerAutomaticCohortIssuanceIfReady(cohortId).catch(() => null);
    }
    return NextResponse.json({ ok: true, cohort: detail });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "cohorts",
      action: "cohorts.patch_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
