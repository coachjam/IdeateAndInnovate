import { NextResponse } from "next/server";
import { verifyAndRecoverPayment } from "@modules/partnerships/service";
import { toSafeErrorPayload, ValidationError } from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const correlationId = createCorrelationId();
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
    logStructuredEvent({
      severity: statusCode >= 500 ? "error" : "warn",
      module: "partnerships",
      action: "partnership.verify_payment_get_failed",
      correlationId,
      errorCode: body.code,
      meta: {
        statusCode,
        message: error instanceof Error ? error.message : String(error),
      },
    });
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function POST(request: Request) {
  const correlationId = createCorrelationId();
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
    logStructuredEvent({
      severity: statusCode >= 500 ? "error" : "warn",
      module: "partnerships",
      action: "partnership.verify_payment_post_failed",
      correlationId,
      errorCode: body.code,
      meta: {
        statusCode,
        message: error instanceof Error ? error.message : String(error),
      },
    });
    return NextResponse.json(body, { status: statusCode });
  }
}
