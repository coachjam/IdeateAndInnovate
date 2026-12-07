import { NextResponse } from "next/server";
import { authorizeSecretRequest } from "@server/_core/jobAuth";
import { runScheduledEmails } from "@server/scheduledRunner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleCron(request: Request) {
  const auth = authorizeSecretRequest(request, "CRON_SECRET", {
    allowQueryKey: true,
  });

  if (!auth.authorized) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status, headers: { "Cache-Control": "no-store" } },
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
