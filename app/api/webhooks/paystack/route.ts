import { NextResponse } from "next/server";
import { processPaystackWebhook } from "@modules/partnerships/service";
import { toSafeErrorPayload } from "@src/shared/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "Paystack Webhook Handler",
    status: "active",
    timestamp: new Date().toISOString(),
  });
}

export async function POST(request: Request) {
  try {
    const signature = request.headers.get("x-paystack-signature");
    const rawBody = await request.text();

    const result = await processPaystackWebhook(rawBody, signature);

    return NextResponse.json({
      received: true,
      ...result,
    });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
