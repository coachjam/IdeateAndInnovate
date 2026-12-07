import crypto from "node:crypto";

const INSECURE_SECRET_DEFAULTS = new Set([
  "development-only-change-me",
  "changeme",
  "secret",
  "cron_secret",
  "job_runner_secret",
  "your_cron_secret",
  "your-cron-secret",
]);

export type SupportedJobSecretEnv = "CRON_SECRET" | "JOB_RUNNER_SECRET";

export type SecretConfigValidation =
  | { status: "missing"; envName: SupportedJobSecretEnv }
  | { status: "invalid_config"; envName: SupportedJobSecretEnv; error: string }
  | { status: "valid"; envName: SupportedJobSecretEnv; secret: string };

export function validateJobSecret(envName: SupportedJobSecretEnv): SecretConfigValidation {
  const raw = process.env[envName]?.trim() ?? "";
  if (!raw) {
    return { status: "missing", envName };
  }
  if (raw.length < 16 || INSECURE_SECRET_DEFAULTS.has(raw.toLowerCase())) {
    return {
      status: "invalid_config",
      envName,
      error: `${envName} must be at least 16 characters and not a default placeholder.`,
    };
  }
  return { status: "valid", envName, secret: raw };
}

export function isSecretConfigured(envName: SupportedJobSecretEnv): boolean {
  return validateJobSecret(envName).status === "valid";
}

function timingSafeMatches(candidate: string, expected: string): boolean {
  const candidateDigest = crypto.createHash("sha256").update(candidate).digest();
  const expectedDigest = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(candidateDigest, expectedDigest);
}

export type SecretAuthResult =
  | { authorized: true }
  | { authorized: false; status: 401 | 503; error: string };

/**
 * Verifies Bearer (and optional `?key=`) secret authentication using timing-safe comparison.
 * Never logs or echoes secret values in errors.
 */
export function authorizeSecretRequest(
  request: Request,
  envName: SupportedJobSecretEnv,
  options: { allowQueryKey?: boolean } = {},
): SecretAuthResult {
  const validation = validateJobSecret(envName);
  if (validation.status === "missing") {
    return { authorized: false, status: 503, error: `${envName} is not configured.` };
  }
  if (validation.status === "invalid_config") {
    return { authorized: false, status: 503, error: validation.error };
  }

  const candidates: string[] = [];
  const authHeader = request.headers.get("authorization")?.trim() ?? "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) candidates.push(bearer);
  }

  if (options.allowQueryKey) {
    try {
      const keyParam = new URL(request.url).searchParams.get("key")?.trim();
      if (keyParam) candidates.push(keyParam);
    } catch {
      // ignore malformed URL
    }
  }

  const ok = candidates.some(candidate => timingSafeMatches(candidate, validation.secret));
  if (!ok) {
    return { authorized: false, status: 401, error: "Unauthorized" };
  }

  return { authorized: true };
}
