import { NextResponse } from "next/server";
import { createMediaAssetRecord } from "@modules/media/service";
import { toSafeErrorPayload, ValidationError } from "@src/shared/errors";
import {
  buildCloudinaryPublicId,
  uploadBufferToCloudinary,
} from "@src/shared/media/cloudinary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2MB

function detectImageFormat(buffer: Buffer): "png" | "jpeg" | "webp" | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "png";
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData().catch(() => null);
    if (!formData) {
      throw new ValidationError("Invalid multipart upload request.");
    }

    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      throw new ValidationError("Please choose an image file to upload.");
    }

    if (file.size <= 0) {
      throw new ValidationError("Uploaded logo file is empty.");
    }

    if (file.size > MAX_LOGO_BYTES) {
      throw new ValidationError("Organisation logo must be 2MB or smaller.");
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const detectedFormat = detectImageFormat(buffer);

    if (!detectedFormat) {
      throw new ValidationError("Logo must be a valid PNG, JPEG, or WebP image.");
    }

    const publicId = buildCloudinaryPublicId({ purpose: "org_logo" });
    const uploaded = await uploadBufferToCloudinary({
      buffer,
      folder: "ii/organisations",
      publicId,
      resourceType: "image",
    });

    const asset = await createMediaAssetRecord({
      providerAssetId: uploaded.publicId,
      secureUrl: uploaded.secureUrl,
      resourceType: "image",
      format: uploaded.format || detectedFormat,
      width: uploaded.width,
      height: uploaded.height,
      bytes: uploaded.bytes,
      altText: "Partner organisation logo",
      uploadPurpose: "org_logo",
    });

    return NextResponse.json({
      ok: true,
      logoAssetId: asset.id,
      logoAssetUrl: asset.secureUrl,
    });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
