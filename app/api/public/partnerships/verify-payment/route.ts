import { NextResponse } from "next/server";
import { verifyAndRecoverPayment } from "@modules/partnerships/service";
import { toSafeErrorPayload, ValidationError } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const reference = url.searchParams.get("reference") || url.searchParams.get("trxref");

    if (!reference) {
      throw new ValidationError("Payment reference is required.");
    }

    const result = await verifyAndRecoverPayment(reference);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function POST(request: Request) {
  try {
    const json = await request.json().catch(() => ({}));
    const reference = json.reference || json.trxref;

    if (!reference) {
      throw new ValidationError("Payment reference is required.");
    }

    const result = await verifyAndRecoverPayment(reference);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
