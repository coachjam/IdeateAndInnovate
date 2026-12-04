import { NextResponse } from "next/server";
import { getLocalStoredObject } from "@server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path: segments } = await context.params;
  if (!segments?.length || segments.some(seg => seg === ".." || seg === "." || seg.includes("\\"))) {
    return new NextResponse("Not found", { status: 404 });
  }

  const key = segments.join("/");
  const obj = getLocalStoredObject(key);
  if (!obj) {
    return new NextResponse("Not found", { status: 404 });
  }

  return new NextResponse(new Uint8Array(obj.data), {
    status: 200,
    headers: {
      "Content-Type": obj.contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}
