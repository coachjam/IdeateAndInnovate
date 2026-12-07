export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly isOperational = true,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class ValidationError extends AppError {
  constructor(message = "Invalid request input.") {
    super(400, "VALIDATION_ERROR", message);
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Authentication is required.") {
    super(401, "UNAUTHENTICATED", message);
  }
}

export class PermissionDeniedError extends AppError {
  constructor(message = "You do not have permission to perform this action.") {
    super(403, "FORBIDDEN", message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "The requested resource was not found.") {
    super(404, "NOT_FOUND", message);
  }
}

export class ConflictError extends AppError {
  constructor(message = "This operation conflicts with an existing record.") {
    super(409, "CONFLICT", message);
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Too many requests. Please wait a moment and try again.") {
    super(429, "RATE_LIMITED", message);
  }
}

export class ConfigurationError extends AppError {
  constructor(message = "Required server configuration is incomplete.") {
    super(503, "CONFIGURATION_ERROR", message);
  }
}

export function toSafeErrorPayload(error: unknown): {
  statusCode: number;
  body: { ok: false; code: string; error: string };
} {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      body: { ok: false, code: error.code, error: error.message },
    };
  }
  return {
    statusCode: 500,
    body: {
      ok: false,
      code: "INTERNAL_ERROR",
      error: "An unexpected server error occurred.",
    },
  };
}
