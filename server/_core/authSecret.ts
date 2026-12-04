import crypto from "node:crypto";

const INSECURE_DEFAULTS = new Set([
  "development-only-change-me",
  "changeme",
  "secret",
  "jwt_secret",
]);

const globalForAuth = globalThis as typeof globalThis & {
  __tnmDevJwtSecret?: Uint8Array;
  __tnmWarnedDevJwtSecret?: boolean;
};

export function getJwtSecretBytes(): Uint8Array {
  const raw = process.env.JWT_SECRET?.trim() ?? "";
  const isProd = process.env.NODE_ENV === "production";

  if (raw && !INSECURE_DEFAULTS.has(raw.toLowerCase())) {
    if (isProd && raw.length < 16) {
      throw new Error(
        "[auth] JWT_SECRET must be at least 16 characters long in production.",
      );
    }
    return new TextEncoder().encode(raw);
  }

  if (isProd) {
    throw new Error(
      "[auth] JWT_SECRET environment variable is missing or uses an insecure default in production.",
    );
  }

  if (!globalForAuth.__tnmDevJwtSecret) {
    globalForAuth.__tnmDevJwtSecret = crypto.randomBytes(32);
    if (!globalForAuth.__tnmWarnedDevJwtSecret) {
      globalForAuth.__tnmWarnedDevJwtSecret = true;
      console.warn(
        "[auth] WARNING: JWT_SECRET is not set — using an ephemeral process-local dev secret. Sessions will invalidate on restart.",
      );
    }
  }

  return globalForAuth.__tnmDevJwtSecret;
}
