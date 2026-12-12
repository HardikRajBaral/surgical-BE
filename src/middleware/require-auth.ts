import type { RequestHandler } from "express";

import { verifyAccessToken } from "../lib/auth.js";
import { ApiError } from "../lib/api-error.js";

/**
 * Rejects requests without a valid `Authorization: Bearer <token>` header and
 * attaches the decoded user to `req.user`.
 */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    next(ApiError.unauthorized("Missing bearer token"));
    return;
  }

  const token = header.slice("Bearer ".length).trim();
  const payload = verifyAccessToken(token);

  if (!payload) {
    next(ApiError.unauthorized("Invalid or expired token"));
    return;
  }

  req.user = { id: payload.sub, username: payload.username };
  next();
};
