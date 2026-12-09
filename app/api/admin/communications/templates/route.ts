import { NextResponse } from "next/server";
import { PERMISSIONS } from "@modules/administration/permissions";
import {
  listCommunicationTemplates,
  upsertCommunicationTemplate,
} from "@modules/communications/service";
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

    const templates = await listCommunicationTemplates();
    return NextResponse.json({ ok: true, templates });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function POST(request: Request) {
  try {
    let adminContext;
    try {
      adminContext = await requirePermission(PERMISSIONS.COMMUNICATIONS_SEND);
    } catch {
      adminContext = await requireAdminSession();
    }

    const json = await request.json();
    const template = await upsertCommunicationTemplate(json, adminContext.profileId);

    return NextResponse.json({ ok: true, template });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
