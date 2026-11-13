import { randomUUID } from "node:crypto";

import type { RequestHandler } from "express";

import { httpLogger } from "../lib/logger.js";

/**
 * Assigns a request id, echoes it in the response, and logs a single line once
 * the response is finished.
 */
export const requestLogger: RequestHandler = (req, res, next) => {
  const incomingId = req.header("x-request-id");
  req.id = incomingId && incomingId.length <= 128 ? incomingId : randomUUID();

  res.setHeader("x-request-id", req.id);

  const startedAt = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs =
      Number(process.hrtime.bigint() - startedAt) / 1_000_000;

    httpLogger.info(`${req.method} ${req.originalUrl} ${res.statusCode}`, {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      ip: req.ip,
      userAgent: req.get("user-agent"),
    });
  });

  next();
};
