import { NextResponse } from "next/server";
import { PERMISSIONS } from "@modules/administration/permissions";
import { getPaymentSettings, updatePaymentSettings } from "@modules/partnerships/service";
import { requireAdminSession, requirePermission } from "@src/shared/auth/session";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    try {
      await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
    } catch {
      await requireAdminSession();
    }

    const settings = await getPaymentSettings();
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function POST(request: Request) {
  try {
    let adminContext;
    try {
      adminContext = await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
    } catch {
      adminContext = await requireAdminSession();
    }

    const json = await request.json();
    const result = await updatePaymentSettings(
      {
        webhookUrl: json.webhookUrl,
        fallbackCallbackUrl: json.fallbackCallbackUrl,
        splitCode: json.splitCode,
      },
      adminContext.profileId,
    );

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
