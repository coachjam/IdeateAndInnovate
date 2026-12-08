import crypto from "node:crypto";
import { getCanonicalEnv } from "../../shared/config/env";

export type UploadPurpose =
  | "dp_template"
  | "dp_portrait"
  | "dp_generated"
  | "gallery"
  | "certificate_template"
  | "certificate_generated"
  | "portrait"
  | "org_logo";

export type MediaAssetRecord = {
  id: string;
  provider: string;
  providerAssetId: string;
  resourceType: "image" | "video";
  format: string;
  secureUrl: string;
  width: number | null;
  height: number | null;
  bytes: number;
  altText: string | null;
  uploadPurpose: UploadPurpose;
  moderationState: "pending" | "approved" | "rejected" | "archived";
  uploadedByAdminId: string | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export function isCloudinaryConfigured(): boolean {
  const env = getCanonicalEnv();
  return Boolean(
    env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret,
  );
}

export function buildCloudinaryPublicId(input: {
  envScope?: string;
  purpose: UploadPurpose;
  cohortId?: string;
}): string {
  const env = getCanonicalEnv();
  const scope = input.envScope || env.nodeEnv || "development";
  const cohortSegment = input.cohortId ? `cohorts/${input.cohortId}` : "global";
  const uniqueId = crypto.randomUUID();

  switch (input.purpose) {
    case "dp_template":
      return `ii/${scope}/dp/templates/${cohortSegment}/${uniqueId}`;
    case "dp_portrait":
      return `ii/${scope}/dp/portraits/${cohortSegment}/${uniqueId}`;
    case "dp_generated":
      return `ii/${scope}/dp/generated/${cohortSegment}/${uniqueId}`;
    case "certificate_template":
      return `ii/${scope}/certificates/templates/${cohortSegment}/${uniqueId}`;
    case "certificate_generated":
      return `ii/${scope}/certificates/${cohortSegment}/${uniqueId}`;
    case "gallery":
      return `ii/${scope}/gallery/${cohortSegment}/${uniqueId}`;
    case "org_logo":
      return `ii/${scope}/organisations/${uniqueId}`;
    case "portrait":
      return `ii/${scope}/people/${uniqueId}`;
    default:
      return `ii/${scope}/misc/${cohortSegment}/${uniqueId}`;
  }
}

export function createCloudinaryUploadSignature(input: {
  publicId: string;
  folder: string;
  timestamp: number;
  transformation?: string;
}): { signature: string; apiKey: string; cloudName: string; timestamp: number } {
  const env = getCanonicalEnv();
  if (!isCloudinaryConfigured()) {
    throw new Error("Cloudinary media credentials are not configured.");
  }

  const paramsToSign: Record<string, string | number> = {
    folder: input.folder,
    public_id: input.publicId,
    timestamp: input.timestamp,
  };
  if (input.transformation) {
    paramsToSign.transformation = input.transformation;
  }

  const sortedKeys = Object.keys(paramsToSign).sort();
  const queryString = sortedKeys
    .map(key => `${key}=${paramsToSign[key]}`)
    .join("&");

  const stringToSign = `${queryString}${env.cloudinaryApiSecret}`;
  const signature = crypto
    .createHash("sha1")
    .update(stringToSign)
    .digest("hex");

  return {
    signature,
    apiKey: env.cloudinaryApiKey,
    cloudName: env.cloudinaryCloudName,
    timestamp: input.timestamp,
  };
}

export async function uploadBufferToCloudinary(input: {
  buffer: Buffer;
  folder: string;
  publicId: string;
  resourceType?: "image" | "video" | "auto";
}): Promise<{
  publicId: string;
  secureUrl: string;
  format: string;
  width: number | null;
  height: number | null;
  bytes: number;
}> {
  const env = getCanonicalEnv();
  if (!isCloudinaryConfigured()) {
    // Fallback mock upload for local testing when Cloudinary keys are absent
    const mockId = input.publicId;
    return {
      publicId: mockId,
      secureUrl: `https://res.cloudinary.com/${env.cloudinaryCloudName || "mock-cloud"}/image/upload/v1/${mockId}.png`,
      format: "png",
      width: 1200,
      height: 1200,
      bytes: input.buffer.length,
    };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const { signature } = createCloudinaryUploadSignature({
    publicId: input.publicId,
    folder: input.folder,
    timestamp,
  });

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(input.buffer)]);
  formData.append("file", blob);
  formData.append("api_key", env.cloudinaryApiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("signature", signature);
  formData.append("public_id", input.publicId);
  formData.append("folder", input.folder);

  const resourceType = input.resourceType || "image";
  const url = `https://api.cloudinary.com/v1_1/${env.cloudinaryCloudName}/${resourceType}/upload`;

  const res = await fetch(url, {
    method: "POST",
    body: formData,
  });
  const json = await res.json();
  if (!res.ok || json.error) {
    throw new Error(json.error?.message || "Cloudinary upload failed.");
  }

  return {
    publicId: json.public_id,
    secureUrl: json.secure_url,
    format: json.format || "png",
    width: json.width ?? null,
    height: json.height ?? null,
    bytes: json.bytes ?? input.buffer.length,
  };
}
