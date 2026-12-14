import { env } from "../config/env.js";
import { logger } from "./logger.js";
import { prisma } from "./prisma.js";

const PURGE_INTERVAL_MS = 60 * 60 * 1000;

export function getTrashCutoff(now = new Date()): Date {
  return new Date(
    now.getTime() - env.INVOICE_TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000,
  );
}

/**
 * Permanently removes invoices whose trash retention window has elapsed.
 * Trash is the only path to deletion, so this keeps the period bounded.
 */
export async function purgeExpiredTrashedInvoices(): Promise<number> {
  const cutoff = getTrashCutoff();
  const result = await prisma.invoice.deleteMany({
    where: { trashedAt: { lt: cutoff } },
  });

  if (result.count > 0) {
    logger.info("Purged expired trashed invoices", {
      count: result.count,
      cutoff: cutoff.toISOString(),
    });
  }

  return result.count;
}

export function startInvoiceTrashPurgeJob(): NodeJS.Timeout {
  void purgeExpiredTrashedInvoices().catch((error: unknown) => {
    logger.error("Initial invoice trash purge failed", { error });
  });

  const timer = setInterval(() => {
    void purgeExpiredTrashedInvoices().catch((error: unknown) => {
      logger.error("Scheduled invoice trash purge failed", { error });
    });
  }, PURGE_INTERVAL_MS);

  timer.unref();
  return timer;
}
