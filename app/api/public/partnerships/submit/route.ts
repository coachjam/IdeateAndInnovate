import { NextResponse } from "next/server";
import { submitPartnershipApplication } from "@modules/partnerships/service";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await submitPartnershipApplication({
      cohortId: body.cohortId || null,
      partnershipType: body.partnershipType || "partner",
      contributionType: body.contributionType || "free",
      organisationName: body.organisationName || "",
      websiteUrl: body.websiteUrl || "",
      socialLinks: body.socialLinks || [],
      logoAssetId: body.logoAssetId || undefined,
      logoAssetUrl: body.logoAssetUrl || undefined,
      organisationDescription: body.organisationDescription || "",
      contactName: body.contactName || "",
      contactEmail: body.contactEmail || "",
      contactPhone: body.contactPhone || "",
      proposal: body.proposal || {},
      proposedAmountMinor: body.proposedAmountMinor ? Number(body.proposedAmountMinor) : undefined,
      inKindDescription: body.inKindDescription || "",
      callbackUrl: body.callbackUrl || undefined,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
