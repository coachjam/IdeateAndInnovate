import { NextResponse } from "next/server";
import { PERMISSIONS } from "@modules/administration/permissions";
import { listPartnershipApplications } from "@modules/partnerships/service";
import { requirePermission } from "@src/shared/auth/session";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.PARTNERSHIPS_READ);
    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const applications = await listPartnershipApplications({
      status: status && status !== "all" ? (status as any) : undefined,
    });
    return NextResponse.json({ ok: true, applications });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
