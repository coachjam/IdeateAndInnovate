import crypto from "node:crypto";
import { z } from "zod";
import { normalizeExternalUrl } from "./url";

export { normalizeExternalUrl };

export const normalizedEmailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(320)
  .transform(v => v.toLowerCase());

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(700)
  .transform((value, ctx) => {
    const normalized = normalizeExternalUrl(value);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Only valid external http:// or https:// URLs are permitted.",
      });
      return z.NEVER;
    }
    return normalized;
  });

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeDisplayName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function hashIpAddress(rawIp: string | null | undefined): string | null {
  const trimmed = rawIp?.split(",")[0]?.trim();
  if (!trimmed) return null;
  const salt = process.env.JWT_SECRET?.trim() || "ii-ip-hash-salt";
  return crypto.createHmac("sha256", salt).update(trimmed).digest("hex").slice(0, 32);
}

export function extractRequestIp(request: Request): string | null {
  return (
    request.headers.get("x-forwarded-for") ||
    request.headers.get("x-real-ip") ||
    null
  );
}
