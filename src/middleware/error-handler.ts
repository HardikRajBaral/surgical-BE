import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

import { env } from "../config/env.js";
import { ApiError } from "../lib/api-error.js";
import { logger } from "../lib/logger.js";

interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId: string;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const apiError = normalizeError(err);

  if (apiError.statusCode >= 500) {
    logger.error(apiError.message, {
      requestId: req.id,
      code: apiError.code,
      method: req.method,
      path: req.originalUrl,
      stack: apiError.stack,
    });
  } else {
    logger.warn(apiError.message, {
      requestId: req.id,
      code: apiError.code,
      method: req.method,
      path: req.originalUrl,
    });
  }

  const body: ErrorBody = {
    error: {
      code: apiError.code,
      message:
        apiError.statusCode >= 500 && env.NODE_ENV === "production"
          ? "Internal server error"
          : apiError.message,
    },
    requestId: req.id,
  };

  if (apiError.details !== undefined) {
    body.error.details = apiError.details;
  }

  res.status(apiError.statusCode).json(body);
};

function normalizeError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;

  if (err instanceof ZodError) {
    return ApiError.badRequest(
      "Validation failed",
      err.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
        code: issue.code,
      })),
    );
  }

  // express.json() raises body-parser errors with a status and `type`.
  if (isBodyParserError(err)) {
    return new ApiError(err.status, err.message, { code: "INVALID_REQUEST" });
  }

  if (err instanceof Error) {
    return new ApiError(500, err.message, {
      cause: err,
      code: "INTERNAL_SERVER_ERROR",
    });
  }

  return new ApiError(500, "Internal server error", {
    code: "INTERNAL_SERVER_ERROR",
  });
}

function isBodyParserError(
  err: unknown,
): err is Error & { status: number; type?: string } {
  return (
    err instanceof Error &&
    "status" in err &&
    typeof (err as { status?: unknown }).status === "number" &&
    (err as { status: number }).status >= 400 &&
    (err as { status: number }).status < 500
  );
}
