import { NextResponse } from "next/server";
import { PERMISSIONS } from "@modules/administration/permissions";
import { listAuditEvents } from "@modules/audit";
import { requirePermission } from "@src/shared/auth/session";
import { toSafeErrorPayload } from "@src/shared/errors";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.AUDIT_READ);
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action") || undefined;
    const entityType = searchParams.get("entityType") || undefined;
    const search = searchParams.get("search") || undefined;
    const limitParam = Number(searchParams.get("limit") || "50");
    const limit = Number.isFinite(limitParam) ? limitParam : 50;

    const entries = await listAuditEvents({
      action,
      entityType,
      search,
      limit,
    });

    return NextResponse.json({ ok: true, entries });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
