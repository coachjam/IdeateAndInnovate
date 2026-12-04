import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { runScheduledEmails } from "@server/scheduledRunner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorizedCronRequest(request: Request, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const authHeader = request.headers.get("authorization") ?? "";
  let queryCandidate = "";
  try {
    const keyParam = new URL(request.url).searchParams.get("key");
    if (keyParam) {
      queryCandidate = `Bearer ${keyParam}`;
    }
  } catch {
    // ignore malformed URL
  }

  const candidates = [authHeader, queryCandidate]
    .filter(Boolean)
    .map(value => Buffer.from(value));

  return candidates.some(
    candidate =>
      candidate.length === expected.length &&
      crypto.timingSafeEqual(candidate, expected),
  );
}

async function handleCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isAuthorizedCronRequest(request, secret)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const summary = await runScheduledEmails();
    return NextResponse.json(
      { ok: true, ...summary },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Run failed.";
    console.error("[cron/reminders] failed:", msg);
    return NextResponse.json(
      { ok: false, error: "Run failed." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export const GET = handleCron;
export const POST = handleCron;
