import crypto from "node:crypto";
import { z } from "zod";

export const normalizedEmailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(320)
  .transform(v => v.toLowerCase());

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .url("Enter a valid URL.")
  .max(700)
  .refine(value => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Only http:// or https:// URLs are permitted.");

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
