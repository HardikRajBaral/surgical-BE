import type { RequestHandler } from "express";
import type { z } from "zod";

import { ApiError } from "../lib/api-error.js";

export interface RequestSchemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

/**
 * Validates and coerces request input with Zod.
 *
 * ```ts
 * router.post("/", validate({ body: createUserSchema }), (req, res) => {
 *   const input = req.body as z.infer<typeof createUserSchema>;
 * });
 * ```
 *
 * Parsed (and therefore sanitized) data replaces the original input.
 */
export const validate = (schemas: RequestSchemas): RequestHandler => {
  return (req, _res, next) => {
    for (const key of ["body", "query", "params"] as const) {
      const schema = schemas[key];
      if (!schema) continue;

      const result = schema.safeParse(req[key]);

      if (!result.success) {
        next(
          ApiError.badRequest(
            "Validation failed",
            result.error.issues.map((issue) => ({
              path: issue.path.join(".") || key,
              message: issue.message,
              code: issue.code,
            })),
          ),
        );
        return;
      }

      // `req.query` is a getter in Express 5, so define an own property to
      // shadow it with the validated value.
      Object.defineProperty(req, key, {
        value: result.data,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }

    next();
  };
};
