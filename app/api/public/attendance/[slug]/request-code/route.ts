import { NextResponse } from "next/server";
import { requestAttendanceVerificationCode } from "@modules/attendance/service";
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
      throw new ValidationError("Invalid verification code request.");
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const result = await requestAttendanceVerificationCode({
      slug,
      payload: rawBody,
      ipHash,
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "attendance",
      action: "attendance.request_code_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
