// Storage helpers backed by Supabase Storage when configured, with an
// in-memory fallback for environments without external storage credentials.

import crypto from "node:crypto";
import { ENV } from "./_core/env.js";

const BUCKET = "email-media";
const globalForStorage = globalThis as typeof globalThis & {
  __tnmLocalStorage?: Map<string, { data: Buffer; contentType: string }>;
};
const localStore = (globalForStorage.__tnmLocalStorage ??= new Map<
  string,
  { data: Buffer; contentType: string }
>());

function supabaseConfig(): { baseUrl: string; serviceKey: string } | null {
  const baseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

  if (!baseUrl || !serviceKey) {
    return null;
  }

  return { baseUrl: baseUrl.replace(/\/+$/, ""), serviceKey };
}

function normalizeKey(relKey: string): string {
  return relKey.replace(/^\/+/, "");
}

function appendHashSuffix(relKey: string): string {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

function publicUrl(baseUrl: string, key: string): string {
  return `${baseUrl}/storage/v1/object/public/${BUCKET}/${key}`;
}

export function getLocalStoredObject(key: string) {
  return localStore.get(normalizeKey(key));
}

export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream",
): Promise<{ key: string; url: string }> {
  const cfg = supabaseConfig();
  const key = appendHashSuffix(normalizeKey(relKey));
  const body = typeof data === "string" ? Buffer.from(data) : Buffer.from(data as any);

  if (!cfg) {
    localStore.set(key, { data: body, contentType });
    return { key, url: `/api/local-storage/${key}` };
  }

  const uploadResp = await fetch(`${cfg.baseUrl}/storage/v1/object/${BUCKET}/${key}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.serviceKey}`,
      "Content-Type": contentType,
      "x-upsert": "false",
    },
    body,
  });

  if (!uploadResp.ok) {
    const msg = await uploadResp.text().catch(() => uploadResp.statusText);
    throw new Error(`Storage upload failed (${uploadResp.status}): ${msg}`);
  }

  return { key, url: publicUrl(cfg.baseUrl, key) };
}

export async function storageGet(relKey: string): Promise<{ key: string; url: string }> {
  const cfg = supabaseConfig();
  const key = normalizeKey(relKey);
  if (!cfg) return { key, url: `/api/local-storage/${key}` };
  return { key, url: publicUrl(cfg.baseUrl, key) };
}

export async function storageGetSignedUrl(relKeyOrUrl: string): Promise<string> {
  if (/^https?:\/\//i.test(relKeyOrUrl) || relKeyOrUrl.startsWith("/api/local-storage/")) {
    return relKeyOrUrl;
  }

  if (relKeyOrUrl.startsWith("/manus-storage/")) {
    const forgeUrl = ENV.forgeApiUrl;
    const forgeKey = ENV.forgeApiKey;
    if (!forgeUrl || !forgeKey) {
      throw new Error("This file was uploaded before the Supabase Storage migration and Forge credentials are no longer configured to retrieve it. Re-upload it to move it to Supabase Storage.");
    }
    const presignUrl = new URL("v1/storage/presign/get", forgeUrl.replace(/\/+$/, "") + "/");
    presignUrl.searchParams.set("path", relKeyOrUrl.replace(/^\/manus-storage\//, ""));
    const resp = await fetch(presignUrl, { headers: { Authorization: `Bearer ${forgeKey}` } });
    if (!resp.ok) throw new Error(`Legacy storage signed URL failed (${resp.status})`);
    const { url } = (await resp.json()) as { url: string };
    return url;
  }

  const cfg = supabaseConfig();
  if (!cfg) return `/api/local-storage/${normalizeKey(relKeyOrUrl)}`;
  return publicUrl(cfg.baseUrl, normalizeKey(relKeyOrUrl));
}
