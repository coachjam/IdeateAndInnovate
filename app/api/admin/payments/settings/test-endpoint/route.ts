import { NextResponse } from "next/server";
import { PERMISSIONS } from "@modules/administration/permissions";
import { testWebhookReachability } from "@modules/partnerships/service";
import { requireAdminSession, requirePermission } from "@src/shared/auth/session";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    try {
      await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
    } catch {
      await requireAdminSession();
    }

    const json = await request.json().catch(() => ({}));
    const result = await testWebhookReachability(json.url);

    return NextResponse.json({
      ok: true,
      reachability: result,
    });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
