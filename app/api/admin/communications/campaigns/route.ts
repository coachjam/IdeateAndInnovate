import { NextResponse } from "next/server";
import { PERMISSIONS } from "@modules/administration/permissions";
import { createAndDispatchCampaign } from "@modules/communications/service";
import { requireAdminSession, requirePermission } from "@src/shared/auth/session";
import { toSafeErrorPayload } from "@src/shared/errors";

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

    const json = await request.json();
    const result = await createAndDispatchCampaign(json, adminContext.profileId);

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
