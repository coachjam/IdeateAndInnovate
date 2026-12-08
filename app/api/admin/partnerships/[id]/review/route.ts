import { NextResponse } from "next/server";
import { reviewPartnershipApplication } from "@modules/partnerships/service";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const action = body.action === "approve" ? "approve" : "reject";
    const notes = body.notes || "";
    // Hardcoded system admin ID for demo / test context if session admin id isn't passed
    const adminId = "s1000000-0000-4000-8000-000000000001";

    await reviewPartnershipApplication(id, action, adminId, notes);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
