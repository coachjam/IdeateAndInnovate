import { NextResponse } from "next/server";
import { z } from "zod";
import {
  listPublicVerificationCohorts,
  verifyCertificatePublic,
} from "@modules/certificates/service";
import { toSafeErrorPayload, ValidationError } from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

const verifySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("cohort_suffix"),
    cohortSlugOrId: z.string().trim().min(1),
    suffix: z.string().trim().min(6),
  }),
  z.object({
    mode: z.literal("full_id"),
    certificateId: z.string().trim().min(6),
  }),
]);

export async function GET() {
  try {
    const cohorts = await listPublicVerificationCohorts();
    return NextResponse.json({ ok: true, cohorts });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function POST(request: Request) {
  const correlationId = createCorrelationId();
  try {
    const body = await request.json().catch(() => null);
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ||
          "Provide a valid cohort and at least the last 6 characters of the certificate ID, or enter the full certificate ID.",
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const result = await verifyCertificatePublic({
      ...parsed.data,
      ipHash,
    });

    return NextResponse.json({
      ok: true,
      found: result.found,
      certificate: result.certificate,
    });
  } catch (error) {
    logStructuredEvent({
      severity: "info",
      module: "certificates",
      action: "certificate.verify_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
