import { NextResponse } from "next/server";
import { listPublicCohorts } from "@modules/cohorts/service";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await listPublicCohorts();
    const cohorts = items.map(item => ({
      id: item.cohort.id,
      slug: item.cohort.slug,
      title: item.cohort.title,
      editionLabel: item.cohort.editionLabel,
      status: item.cohort.status,
      partnershipEnabled: item.config?.partnershipEnabled ?? true,
    }));
    return NextResponse.json({ ok: true, cohorts });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
