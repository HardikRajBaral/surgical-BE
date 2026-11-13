import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";

import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error-handler.js";
import { notFoundHandler } from "./middleware/not-found.js";
import { requestLogger } from "./middleware/request-logger.js";
import { apiRouter } from "./routes/index.js";
import { healthRouter } from "./routes/health.route.js";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");

  // Trust the first reverse proxy (nginx, load balancer) so `req.ip` and
  // secure-cookie detection work correctly in production.
  if (env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  app.use(helmet());
  app.use(
    cors({
      origin:
        env.CORS_ORIGIN === "*"
          ? true
          : env.CORS_ORIGIN.split(",").map((origin) => origin.trim()),
      credentials: env.CORS_ORIGIN !== "*",
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.use(requestLogger);

  // Operational probes stay unversioned so infrastructure configuration
  // (Kubernetes, Docker, load balancers) does not change with the API version.
  app.use("/health", healthRouter);

  app.get("/", (_req, res) => {
    res.json({
      name: "surgical-be",
      version: "0.1.0",
      health: "/health",
    });
  });

  app.use("/api/v1", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
