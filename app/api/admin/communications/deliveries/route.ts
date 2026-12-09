import { NextResponse } from "next/server";
import { PERMISSIONS } from "@modules/administration/permissions";
import {
  listCommunicationDeliveries,
} from "@modules/communications/service";
import { retryFailedDelivery } from "@src/shared/jobs/outboxProcessor";
import { requireAdminSession, requirePermission } from "@src/shared/auth/session";
import { toSafeErrorPayload, ValidationError } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    try {
      await requirePermission(PERMISSIONS.COMMUNICATIONS_SEND);
    } catch {
      await requireAdminSession();
    }

    const url = new URL(request.url);
    const state = url.searchParams.get("state") || undefined;
    const cohortId = url.searchParams.get("cohortId") || undefined;
    const search = url.searchParams.get("search") || undefined;
    const limit = url.searchParams.get("limit") ? Number(url.searchParams.get("limit")) : undefined;

    const deliveries = await listCommunicationDeliveries({
      state: state as any,
      cohortId,
      search,
      limit,
    });

    return NextResponse.json({ ok: true, deliveries });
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

    const json = await request.json().catch(() => ({}));
    if (!json.deliveryId) {
      throw new ValidationError("deliveryId is required.");
    }

    await retryFailedDelivery(json.deliveryId, adminContext.profileId);
    return NextResponse.json({ ok: true, message: "Delivery re-enqueued successfully." });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
