/**
 * Error with an HTTP status code and an optional machine-readable payload.
 * Throw this from route handlers/middleware to produce a controlled response.
 */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;
  readonly isOperational: boolean;

  constructor(
    statusCode: number,
    message: string,
    options: { code?: string; details?: unknown; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });

    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = options.code ?? defaultCode(statusCode);
    this.details = options.details;
    this.isOperational = true;

    Error.captureStackTrace?.(this, ApiError);
  }

  static badRequest(message = "Bad request", details?: unknown) {
    return new ApiError(400, message, { details });
  }

  static unauthorized(message = "Unauthorized") {
    return new ApiError(401, message);
  }

  static forbidden(message = "Forbidden") {
    return new ApiError(403, message);
  }

  static notFound(message = "Not found") {
    return new ApiError(404, message);
  }

  static conflict(message = "Conflict", details?: unknown) {
    return new ApiError(409, message, { details });
  }
}

function defaultCode(statusCode: number): string {
  switch (statusCode) {
    case 400:
      return "BAD_REQUEST";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 422:
      return "UNPROCESSABLE_ENTITY";
    case 429:
      return "TOO_MANY_REQUESTS";
    default:
      return statusCode >= 500 ? "INTERNAL_SERVER_ERROR" : "ERROR";
  }
}
