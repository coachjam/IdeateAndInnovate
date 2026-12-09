import { NextResponse } from "next/server";
import { PERMISSIONS } from "@modules/administration/permissions";
import { retryDeadLetterJob } from "@src/shared/jobs/outboxProcessor";
import { requireAdminSession, requirePermission } from "@src/shared/auth/session";
import { toSafeErrorPayload, ValidationError } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    let adminContext;
    try {
      adminContext = await requirePermission(PERMISSIONS.COMMUNICATIONS_SEND);
    } catch {
      adminContext = await requireAdminSession();
    }

    const json = await request.json().catch(() => ({}));
    if (!json.jobId) {
      throw new ValidationError("jobId is required.");
    }

    await retryDeadLetterJob(json.jobId, adminContext.profileId);
    return NextResponse.json({ ok: true, message: "Job reset to queued status." });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
