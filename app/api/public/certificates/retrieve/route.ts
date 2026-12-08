import { NextResponse } from "next/server";
import { z } from "zod";
import {
  RETRIEVAL_GENERIC_ERROR,
  retrieveParticipantCertificate,
} from "@modules/certificates/service";
import { toSafeErrorPayload } from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

const retrieveSchema = z.object({
  fullName: z.string().trim().min(1),
  certificateId: z.string().trim().min(1),
  cohortSlug: z.string().trim().optional(),
});

export async function POST(request: Request) {
  const correlationId = createCorrelationId();
  try {
    const body = await request.json().catch(() => null);
    const parsed = retrieveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, code: "NOT_FOUND", error: RETRIEVAL_GENERIC_ERROR },
        { status: 404 },
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const certificate = await retrieveParticipantCertificate({
      fullName: parsed.data.fullName,
      certificateId: parsed.data.certificateId,
      cohortSlug: parsed.data.cohortSlug,
      ipHash,
    });

    return NextResponse.json({ ok: true, certificate });
  } catch (error) {
    logStructuredEvent({
      severity: "info",
      module: "certificates",
      action: "certificate.retrieve_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
