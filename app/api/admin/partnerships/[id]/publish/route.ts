import { NextResponse } from "next/server";
import { publishPartnershipOrganisation } from "@modules/partnerships/service";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const adminId = "s1000000-0000-4000-8000-000000000001";

    await publishPartnershipOrganisation(id, adminId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
