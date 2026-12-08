import { NextResponse } from "next/server";
import { submitAttendanceWithCode } from "@modules/attendance/service";
import { toSafeErrorPayload, ValidationError } from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const correlationId = createCorrelationId();
  try {
    const { slug } = await context.params;
    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      throw new ValidationError("Invalid attendance verification payload.");
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const result = await submitAttendanceWithCode({
      slug,
      payload: rawBody,
      ipHash,
    });

    return NextResponse.json({ ok: true, record: result }, { status: 201 });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "attendance",
      action: "attendance.verify_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
