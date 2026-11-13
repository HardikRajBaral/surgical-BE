import { Router } from "express";

import { prisma } from "../lib/prisma.js";
import { logger } from "../lib/logger.js";

export const healthRouter = Router();

async function checkDatabase(): Promise<{ status: "up" | "down"; latencyMs: number }> {
  const startedAt = process.hrtime.bigint();

  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: "up",
      latencyMs: Number((Number(process.hrtime.bigint() - startedAt) / 1_000_000).toFixed(2)),
    };
  } catch (error) {
    logger.error("Database health check failed", { error });
    return {
      status: "down",
      latencyMs: Number((Number(process.hrtime.bigint() - startedAt) / 1_000_000).toFixed(2)),
    };
  }
}

/**
 * Liveness probe. Does not touch external dependencies.
 */
healthRouter.get("/live", (_req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

/**
 * Readiness probe. Verifies the API can reach PostgreSQL.
 */
healthRouter.get("/", async (_req, res) => {
  const database = await checkDatabase();
  const isHealthy = database.status === "up";

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "ok" : "degraded",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Number(process.uptime().toFixed(2)),
    environment: process.env.NODE_ENV ?? "development",
    checks: {
      database,
    },
  });
});
