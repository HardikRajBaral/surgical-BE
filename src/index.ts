import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { startInvoiceTrashPurgeJob } from "./lib/invoice-trash.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();

const trashPurgeTimer = startInvoiceTrashPurgeJob();

const server = app.listen(env.PORT, () => {
  logger.info(`API listening on http://localhost:${env.PORT}`, {
    environment: env.NODE_ENV,
  });
});

server.on("error", (error) => {
  logger.error("HTTP server error", { error });
  process.exit(1);
});

let isShuttingDown = false;

function shutdown(signal: string): void {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info(`Received ${signal}, shutting down gracefully`);

  clearInterval(trashPurgeTimer);

  // Do not let a hanging connection block shutdown forever.
  const forceExitTimer = setTimeout(() => {
    logger.error("Graceful shutdown timed out, forcing exit");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  server.close((error) => {
    if (error) {
      logger.error("Error while closing HTTP server", { error });
    }

    prisma
      .$disconnect()
      .catch((disconnectError: unknown) => {
        logger.error("Error while disconnecting Prisma", {
          error: disconnectError,
        });
      })
      .finally(() => {
        clearTimeout(forceExitTimer);
        logger.info("Shutdown complete");
        process.exit(error ? 1 : 0);
      });
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled promise rejection", { error: reason });
});

process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception", { error });
  shutdown("uncaughtException");
});
