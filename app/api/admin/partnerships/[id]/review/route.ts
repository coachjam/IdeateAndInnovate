import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@server/local-auth";
import { PERMISSIONS } from "@modules/administration/permissions";
import { reviewPartnershipApplication } from "@modules/partnerships/service";
import { requirePermission } from "@src/shared/auth/session";
import { PermissionDeniedError, toSafeErrorPayload, ValidationError } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const actor = await requirePermission(PERMISSIONS.PARTNERSHIPS_REVIEW);
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new ValidationError("Invalid review payload.");
    }

    const action = body.action;
    if (action !== "approve" && action !== "reject" && action !== "clarify") {
      throw new ValidationError("Invalid review action. Must be approve, reject, or clarify.");
    }

    const notes = typeof body.notes === "string" ? body.notes : "";
    await reviewPartnershipApplication(id, action, actor.profileId, notes);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
