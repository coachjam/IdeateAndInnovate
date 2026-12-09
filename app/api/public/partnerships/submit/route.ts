import { NextResponse } from "next/server";
import { submitPartnershipApplication } from "@modules/partnerships/service";
import { toSafeErrorPayload, ValidationError } from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { isValidHttpUrl } from "@src/shared/payments/paystack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveRequestOrigin(request: Request): string | null {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim();
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (host && !host.startsWith("localhost") && !host.startsWith("127.0.0.1") ? "https" : "http");
  if (host) {
    const candidate = `${proto}://${host}`;
    if (isValidHttpUrl(candidate)) return candidate;
  }
  try {
    const parsed = new URL(request.url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function POST(request: Request) {
  const correlationId = createCorrelationId();
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ValidationError("Invalid request payload.");
    }

    const requestOrigin = resolveRequestOrigin(request);
    const derivedCallbackUrl =
      typeof body.callbackUrl === "string" && body.callbackUrl.trim()
        ? body.callbackUrl.trim()
        : requestOrigin
          ? `${requestOrigin}/partner-with-us/status`
          : undefined;

    const rawAmount =
      body.proposedAmountMinor !== undefined && body.proposedAmountMinor !== null && body.proposedAmountMinor !== ""
        ? Number(body.proposedAmountMinor)
        : undefined;

    const result = await submitPartnershipApplication({
      cohortId: typeof body.cohortId === "string" ? body.cohortId : null,
      partnershipType: body.partnershipType || "partner",
      contributionType: body.contributionType || "free",
      organisationName: typeof body.organisationName === "string" ? body.organisationName : "",
      websiteUrl: typeof body.websiteUrl === "string" ? body.websiteUrl : "",
      socialLinks: Array.isArray(body.socialLinks) ? body.socialLinks : [],
      logoAssetId: typeof body.logoAssetId === "string" ? body.logoAssetId : undefined,
      logoAssetUrl: typeof body.logoAssetUrl === "string" ? body.logoAssetUrl : undefined,
      organisationDescription:
        typeof body.organisationDescription === "string" ? body.organisationDescription : "",
      contactName: typeof body.contactName === "string" ? body.contactName : "",
      contactEmail: typeof body.contactEmail === "string" ? body.contactEmail : "",
      contactPhone: typeof body.contactPhone === "string" ? body.contactPhone : "",
      proposal:
        body.proposal && typeof body.proposal === "object" && !Array.isArray(body.proposal)
          ? body.proposal
          : {},
      proposedAmountMinor: rawAmount,
      inKindDescription: typeof body.inKindDescription === "string" ? body.inKindDescription : "",
      callbackUrl: derivedCallbackUrl,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    logStructuredEvent({
      severity: statusCode >= 500 ? "error" : "warn",
      module: "partnerships",
      action: "partnership.submit_failed",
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
