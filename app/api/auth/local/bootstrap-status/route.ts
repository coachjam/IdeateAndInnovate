import { NextResponse } from "next/server";
import { countUsers } from "@server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const available = (await countUsers()) === 0;
    return NextResponse.json(
      { available },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[Local auth] bootstrap-status failed", error);
    return NextResponse.json(
      { error: "Unable to check bootstrap status" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
