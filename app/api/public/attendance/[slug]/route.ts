import { NextResponse } from "next/server";
import { getPublicCohortAttendanceState } from "@modules/attendance/service";
import {
  NotFoundError,
  RateLimitError,
  toSafeErrorPayload,
} from "@src/shared/errors";
import { checkRateLimit } from "@src/shared/rate-limit";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const url = new URL(request.url);
    const sessionId = url.searchParams.get("sessionId") || undefined;
    const q = url.searchParams.get("q") || undefined;

    if (q && q.trim().length > 0) {
      const ipHash = hashIpAddress(extractRequestIp(request));
      const limit = checkRateLimit(`attendance-search:ip:${ipHash || "anon"}`, {
        limit: 60,
        windowMs: 60_000,
      });
      if (!limit.allowed) {
        throw new RateLimitError(
          "Too many search requests. Please wait a moment and try again.",
        );
      }
    }

    const state = await getPublicCohortAttendanceState({
      slug,
      sessionId,
      searchQuery: q,
    });

    if (!state) {
      throw new NotFoundError("Cohort not found.");
    }

    return NextResponse.json({ ok: true, ...state });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
