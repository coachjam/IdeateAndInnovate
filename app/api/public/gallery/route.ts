import { NextResponse } from "next/server";
import { getPublicCentralGalleryFeed } from "@modules/media/service";
import { toSafeErrorPayload } from "@src/shared/errors";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const cohortSlug = url.searchParams.get("cohort") || "all";
    const items = await getPublicCentralGalleryFeed(cohortSlug);
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
