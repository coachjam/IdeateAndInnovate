import { NextResponse } from "next/server";
import { PERMISSIONS } from "@modules/administration/permissions";
import { getCommunicationsTelemetry } from "@modules/communications/service";
import { requireAdminSession, requirePermission } from "@src/shared/auth/session";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    try {
      await requirePermission(PERMISSIONS.COMMUNICATIONS_SEND);
    } catch {
      await requireAdminSession();
    }

    const telemetry = await getCommunicationsTelemetry();
    return NextResponse.json({ ok: true, telemetry });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
