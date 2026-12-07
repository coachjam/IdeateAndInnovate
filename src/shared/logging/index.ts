import crypto from "node:crypto";

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|otp|verification[_-]?code|code[_-]?hash|authorization|cookie|api[_-]?key|service[_-]?role|private[_-]?key/i;

export type LogSeverity = "info" | "warn" | "error";

export function createCorrelationId(): string {
  return crypto.randomUUID();
}

export function sanitizeAuditMetadata(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[Truncated]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map(item => sanitizeAuditMetadata(item, depth + 1));
  }
  if (typeof value === "object") {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        clean[key] = "[REDACTED]";
      } else {
        clean[key] = sanitizeAuditMetadata(val, depth + 1);
      }
    }
    return clean;
  }
  return String(value);
}

export function logStructuredEvent(input: {
  severity: LogSeverity;
  module: string;
  action: string;
  correlationId?: string;
  entityRef?: string;
  errorCode?: string;
  meta?: Record<string, unknown>;
}): void {
  const payload = {
    timestamp: new Date().toISOString(),
    severity: input.severity,
    environment: process.env.NODE_ENV ?? "development",
    correlationId: input.correlationId ?? createCorrelationId(),
    module: input.module,
    action: input.action,
    ...(input.entityRef ? { entityRef: input.entityRef } : {}),
    ...(input.errorCode ? { errorCode: input.errorCode } : {}),
    ...(input.meta ? { meta: sanitizeAuditMetadata(input.meta) } : {}),
  };

  const line = JSON.stringify(payload);
  if (input.severity === "error") {
    console.error(line);
  } else if (input.severity === "warn") {
    console.warn(line);
  } else if (process.env.NODE_ENV !== "test") {
    console.info(line);
  }
}
