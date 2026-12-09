import { NextResponse } from "next/server";
import { authorizeSecretRequest } from "@server/_core/jobAuth";
import { processOutboxBatch } from "@src/shared/jobs/outboxProcessor";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleWorker(request: Request) {
  // Authorize with either JOB_RUNNER_SECRET or CRON_SECRET using timing-safe comparison
  let auth = authorizeSecretRequest(request, "JOB_RUNNER_SECRET", {
    allowQueryKey: true,
  });

  if (!auth.authorized) {
    auth = authorizeSecretRequest(request, "CRON_SECRET", {
      allowQueryKey: true,
    });
  }

  if (!auth.authorized) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const url = new URL(request.url);
    const batchSize = url.searchParams.get("batchSize")
      ? Number(url.searchParams.get("batchSize"))
      : 20;

    const summary = await processOutboxBatch({ batchSize });

    return NextResponse.json(
      { ok: true, ...summary },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, {
      status: statusCode,
      headers: { "Cache-Control": "no-store" },
    });
  }
}

export const GET = handleWorker;
export const POST = handleWorker;
