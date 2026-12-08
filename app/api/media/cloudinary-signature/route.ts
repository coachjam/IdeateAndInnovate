import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest } from "@server/local-auth";
import { PERMISSIONS } from "@modules/administration/permissions";
import { requireAnyPermission } from "@src/shared/auth/session";
import {
  PermissionDeniedError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";
import { createCloudinaryUploadSignature, isCloudinaryConfigured } from "@src/shared/media/cloudinary";
import { createMediaAssetRecord } from "@modules/media/service";

const signatureRequestSchema = z.object({
  publicId: z.string().trim().min(5),
  folder: z.string().trim().min(2),
  timestamp: z.number().int().positive(),
  uploadPurpose: z.enum([
    "dp_template",
    "dp_portrait",
    "dp_generated",
    "gallery",
    "certificate_template",
    "certificate_generated",
    "portrait",
    "org_logo",
  ]),
});

const recordAssetSchema = z.object({
  providerAssetId: z.string().trim().min(3),
  secureUrl: z.string().trim().url(),
  resourceType: z.enum(["image", "video"]).default("image"),
  format: z.string().trim().default("png"),
  width: z.number().int().nullable().optional(),
  height: z.number().int().nullable().optional(),
  bytes: z.number().int().nonnegative().default(0),
  altText: z.string().trim().nullable().optional(),
  uploadPurpose: z.enum([
    "dp_template",
    "dp_portrait",
    "dp_generated",
    "gallery",
    "certificate_template",
    "certificate_generated",
    "portrait",
    "org_logo",
  ]),
});

export async function POST(request: Request) {
  const correlationId = createCorrelationId();
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const actor = await requireAnyPermission([
      PERMISSIONS.GALLERY_MANAGE,
      PERMISSIONS.DP_MANAGE,
      PERMISSIONS.CERTIFICATES_ISSUE,
    ]);
    const rawBody = await request.json().catch(() => null);
    const action = rawBody?.action;

    if (action === "get_signature") {
      const parsed = signatureRequestSchema.safeParse(rawBody?.payload);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message || "Invalid signature payload.",
        );
      }
      if (!isCloudinaryConfigured()) {
        throw new ValidationError("Cloudinary credentials are not configured on the server.");
      }
      const data = parsed.data;
      const signed = createCloudinaryUploadSignature({
        publicId: data.publicId,
        folder: data.folder,
        timestamp: data.timestamp,
      });
      return NextResponse.json({ ok: true, ...signed });
    }

    if (action === "record_asset") {
      const parsed = recordAssetSchema.safeParse(rawBody?.payload);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message || "Invalid media record payload.",
        );
      }
      const data = parsed.data;
      const asset = await createMediaAssetRecord({
        ...data,
        uploadedByAdminId: actor.profileId,
      });
      return NextResponse.json({ ok: true, asset }, { status: 201 });
    }

    throw new ValidationError("Unknown media action requested.");
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "media",
      action: "media.signature_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
