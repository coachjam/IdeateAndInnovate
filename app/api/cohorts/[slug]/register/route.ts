import { NextResponse } from "next/server";
import {
  getPublicCohortRegistrationForm,
  submitCohortRegistration,
} from "@modules/registrations/service";
import {
  NotFoundError,
  RateLimitError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { checkRateLimit } from "@src/shared/rate-limit";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const payload = await getPublicCohortRegistrationForm(slug);
    if (!payload) {
      throw new NotFoundError("Cohort not found.");
    }
    return NextResponse.json({ ok: true, ...payload });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const correlationId = createCorrelationId();
  try {
    const { slug } = await context.params;
    const ipHash = hashIpAddress(extractRequestIp(request));
    const ipLimit = checkRateLimit(`cohort-register:ip:${ipHash || "anon"}`, {
      limit: 12,
      windowMs: 60_000,
    });
    if (!ipLimit.allowed) {
      throw new RateLimitError(
        "Too many registration attempts. Please wait a minute and try again.",
      );
    }

    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      throw new ValidationError("Invalid registration submission payload.");
    }

    const answersObj = (rawBody as Record<string, unknown>).answers;
    if (answersObj && typeof answersObj === "object") {
      const emailCandidate = Object.values(answersObj).find(
        val => typeof val === "string" && val.includes("@"),
      );
      if (typeof emailCandidate === "string" && emailCandidate.trim()) {
        const emailLimit = checkRateLimit(
          `cohort-register:email:${slug}:${emailCandidate.trim().toLowerCase()}`,
          { limit: 5, windowMs: 300_000 },
        );
        if (!emailLimit.allowed) {
          throw new RateLimitError(
            "Too many attempts for this email. Please wait a few minutes before retrying.",
          );
        }
      }
    }

    const result = await submitCohortRegistration({
      slug,
      payload: rawBody,
      ipHash,
      correlationId,
    });

    return NextResponse.json({ ok: true, registration: result }, { status: 201 });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "registrations",
      action: "public_register.failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
