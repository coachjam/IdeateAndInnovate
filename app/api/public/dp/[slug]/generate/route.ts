import { NextResponse } from "next/server";
import { getPublicDpState, generateParticipantDp } from "@modules/media/service";
import { toSafeErrorPayload, ValidationError } from "@src/shared/errors";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const formData = await request.formData().catch(() => null);
    if (!formData) {
      throw new ValidationError("Invalid multipart form submission.");
    }

    const templateId = formData.get("templateId");
    const displayName = formData.get("displayName");
    const portraitFile = formData.get("portrait");
    const verificationEmail = formData.get("verificationEmail");
    const verificationRef = formData.get("verificationRef");

    if (
      typeof templateId !== "string" ||
      typeof displayName !== "string" ||
      !(portraitFile instanceof File)
    ) {
      throw new ValidationError("Missing template, display name, or portrait image file.");
    }

    const buffer = Buffer.from(await portraitFile.arrayBuffer());
    const ipHash = hashIpAddress(extractRequestIp(request));

    const result = await generateParticipantDp({
      slug,
      templateId,
      displayName,
      portraitBuffer: buffer,
      verificationEmail: typeof verificationEmail === "string" ? verificationEmail : undefined,
      verificationRef: typeof verificationRef === "string" ? verificationRef : undefined,
      ipHash,
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
