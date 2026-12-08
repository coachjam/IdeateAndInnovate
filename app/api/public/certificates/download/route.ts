import { NextResponse } from "next/server";
import { renderCertificateDownloadByToken } from "@modules/certificates/service";
import { toSafeErrorPayload } from "@src/shared/errors";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const token = url.searchParams.get("token") || "";
    const disposition =
      url.searchParams.get("preview") === "1" ? "inline" : "attachment";

    const rendered = await renderCertificateDownloadByToken(token);

    return new Response(new Uint8Array(rendered.content), {
      status: 200,
      headers: {
        "Content-Type": rendered.mimeType,
        "Content-Disposition": `${disposition}; filename="${rendered.filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
