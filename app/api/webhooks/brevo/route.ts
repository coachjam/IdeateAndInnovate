import { NextResponse } from "next/server";
import { processBrevoWebhook } from "@modules/communications/service";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "Brevo Transactional Webhook Processor",
    status: "active",
    timestamp: new Date().toISOString(),
  });
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const result = await processBrevoWebhook(rawBody, request.headers);

    return NextResponse.json({
      received: true,
      ...result,
    });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
