import { NextResponse } from "next/server";
import { listPartnershipApplications } from "@modules/partnerships/service";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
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
