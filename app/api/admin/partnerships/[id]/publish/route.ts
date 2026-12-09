import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@server/local-auth";
import { PERMISSIONS } from "@modules/administration/permissions";
import { publishPartnershipOrganisation } from "@modules/partnerships/service";
import { requirePermission } from "@src/shared/auth/session";
import { PermissionDeniedError, toSafeErrorPayload } from "@src/shared/errors";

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
    const actor = await requirePermission(PERMISSIONS.PARTNERSHIPS_PUBLISH);
    const { id } = await params;

    await publishPartnershipOrganisation(id, actor.profileId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
