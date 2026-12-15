import type { RequestHandler } from "express";

import { env } from "../config/env.js";
import { Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/api-error.js";
import { verifyPassword } from "../lib/auth.js";
import { purgeExpiredTrashedInvoices } from "../lib/invoice-trash.js";
import { prisma } from "../lib/prisma.js";
import type {
  CreateInvoiceInput,
  ReturnInvoiceInput,
  TrashInvoiceInput,
} from "../lib/validation/invoice.js";

function isPrismaError(error: unknown, code: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === code
  );
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * GET /api/v1/invoices
 * Lists active invoices with their line items, newest first. Returned invoices
 * stay visible for audit purposes; trashed invoices live in `/trash`.
 */
export const listInvoices: RequestHandler = async (_req, res) => {
  const invoices = await prisma.invoice.findMany({
    where: { trashedAt: null },
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });

  res.json(invoices);
};

/**
 * GET /api/v1/invoices/trash
 * Lists restorable trashed invoices with their retention deadline.
 */
export const listTrashedInvoices: RequestHandler = async (_req, res) => {
  await purgeExpiredTrashedInvoices();

  const invoices = await prisma.invoice.findMany({
    where: { trashedAt: { not: null } },
    include: { items: true },
    orderBy: { trashedAt: "desc" },
  });

  res.json({
    invoices,
    retentionDays: env.INVOICE_TRASH_RETENTION_DAYS,
  });
};

/**
 * GET /api/v1/invoices/:id
 */
export const getInvoiceById: RequestHandler = async (req, res) => {
  const { id } = req.params as { id: string };

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { items: true },
  });

  if (!invoice) {
    throw ApiError.notFound(`Invoice ${id} not found`);
  }

  res.json(invoice);
};

/**
 * POST /api/v1/invoices
 * Looks up inventory prices, deducts stock, calculates subtotal/VAT/grand total,
 * attaches seller info from env, and persists the invoice in a transaction.
 */
export const createInvoice: RequestHandler = async (req, res) => {
  const input = req.body as CreateInvoiceInput;

  // Combine duplicate inventoryIds in the request before checking stock
  const requestedQuantities = new Map<string, number>();
  for (const item of input.items) {
    requestedQuantities.set(
      item.inventoryId,
      (requestedQuantities.get(item.inventoryId) ?? 0) + item.quantity,
    );
  }

  const inventoryIds = [...requestedQuantities.keys()];

  try {
    const invoice = await prisma.$transaction(async (tx) => {
      const products = await tx.inventory.findMany({
        where: { id: { in: inventoryIds } },
      });

      const productById = new Map(products.map((p) => [p.id, p]));

      const invoiceItemsData: {
        inventoryId: string;
        productName: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
      }[] = [];

      for (const [inventoryId, requestedQty] of requestedQuantities) {
        const product = productById.get(inventoryId);
        if (!product) {
          throw ApiError.notFound(`Inventory item ${inventoryId} not found`);
        }

        if (product.quantity < requestedQty) {
          throw ApiError.badRequest(
            `Insufficient stock for "${product.productName}". Available: ${product.quantity}, requested: ${requestedQty}`,
          );
        }

        const newQuantity = product.quantity - requestedQty;
        const updated = await tx.inventory.updateMany({
          where: { id: product.id, quantity: { gte: requestedQty } },
          data: {
            quantity: { decrement: requestedQty },
            ...(newQuantity === 0 ? { status: "OUT_OF_STOCK" } : {}),
          },
        });

        if (updated.count === 0) {
          throw ApiError.conflict(
            `Insufficient stock for "${product.productName}"`,
          );
        }

        const lineTotal = round2(product.price * requestedQty);
        invoiceItemsData.push({
          inventoryId: product.id,
          productName: product.productName,
          unitPrice: product.price,
          quantity: requestedQty,
          lineTotal,
        });
      }

      const subtotal = round2(
        invoiceItemsData.reduce((sum, item) => sum + item.lineTotal, 0),
      );
      const vatRate = input.vatRate ?? env.DEFAULT_VAT_PERCENT;
      const vatAmount = round2(subtotal * (vatRate / 100));
      const totalAmount = round2(subtotal + vatAmount);

      return tx.invoice.create({
        data: {
          invoiceNumber: input.invoiceNumber,
          customerName: input.customerName,
          companyName: input.companyName,
          customerAddress: input.customerAddress,
          customerType: input.customerType,
          vatNumber: input.vatNumber,
          subtotal,
          vatRate,
          vatAmount,
          totalAmount,
          sellerName: env.SELLER_COMPANY_NAME,
          sellerAddress: env.SELLER_ADDRESS,
          sellerVat: env.SELLER_VAT_NUMBER,
          sellerPhone: env.SELLER_PHONE,
          items: {
            create: invoiceItemsData,
          },
        },
        include: { items: true },
      });
    });

    res.status(201).json(invoice);
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      throw ApiError.conflict(
        `Invoice with number "${input.invoiceNumber}" already exists`,
      );
    }

    throw error;
  }
};

/**
 * POST /api/v1/invoices/:id/trash
 * Password-protected soft delete. The invoice can be restored until the
 * retention window expires, after which the scheduled purge removes it.
 */
export const trashInvoice: RequestHandler = async (req, res) => {
  const { id } = req.params as { id: string };
  const input = req.body as TrashInvoiceInput;
  const actor = req.user?.username ?? "system";

  const user = req.user
    ? await prisma.user.findUnique({ where: { id: req.user.id } })
    : null;

  if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
    // Deliberately not a 401: the API client treats 401 as a dead session and
    // signs the user out. A wrong password must only fail this action.
    throw ApiError.forbidden("Incorrect password. The invoice was not deleted.");
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { items: true },
  });

  if (!invoice) {
    throw ApiError.notFound(`Invoice ${id} not found`);
  }

  if (invoice.trashedAt) {
    throw ApiError.conflict("Invoice is already in Trash");
  }

  const updated = await prisma.invoice.update({
    where: { id },
    data: {
      // Release the invoice number immediately so it can be reused, while
      // keeping the original number for the Trash view and printed copy.
      invoiceNumber: `${invoice.invoiceNumber}--trash-${invoice.id}`,
      trashOriginalNumber: invoice.invoiceNumber,
      trashedAt: new Date(),
      trashedBy: actor,
      trashReason: input.reason ?? null,
    },
    include: { items: true },
  });

  res.json(updated);
};

/**
 * POST /api/v1/invoices/:id/restore
 * Moves a trashed invoice back to the active list.
 */
export const restoreInvoice: RequestHandler = async (req, res) => {
  const { id } = req.params as { id: string };

  const invoice = await prisma.invoice.findUnique({ where: { id } });

  if (!invoice) {
    throw ApiError.notFound(`Invoice ${id} not found`);
  }

  if (!invoice.trashedAt) {
    throw ApiError.conflict("Invoice is not in Trash");
  }

  const originalNumber = invoice.trashOriginalNumber ?? invoice.invoiceNumber;

  const numberConflict = await prisma.invoice.findFirst({
    where: { invoiceNumber: originalNumber, id: { not: id } },
  });

  if (numberConflict) {
    throw ApiError.conflict(
      `Cannot restore this invoice: number "${originalNumber}" is now used by another invoice`,
    );
  }

  try {
    const restored = await prisma.invoice.update({
      where: { id },
      data: {
        invoiceNumber: originalNumber,
        trashOriginalNumber: null,
        trashedAt: null,
        trashedBy: null,
        trashReason: null,
      },
      include: { items: true },
    });

    res.json(restored);
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      throw ApiError.conflict(
        `Cannot restore this invoice: number "${originalNumber}" is now used by another invoice`,
      );
    }

    throw error;
  }
};

/**
 * POST /api/v1/invoices/:id/return
 * Cancels an invoice and puts every line item's quantity back into inventory.
 * A returned invoice can only be returned once.
 */
export const returnInvoice: RequestHandler = async (req, res) => {
  const { id } = req.params as { id: string };
  const input = req.body as ReturnInvoiceInput;
  const actor = req.user?.username ?? "system";

  const returned = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!invoice) {
      throw ApiError.notFound(`Invoice ${id} not found`);
    }

    if (invoice.trashedAt) {
      throw ApiError.conflict("Restore the invoice before returning it");
    }

    if (invoice.returnedAt) {
      throw ApiError.conflict("Invoice has already been returned");
    }

    const marked = await tx.invoice.updateMany({
      where: { id, trashedAt: null, returnedAt: null },
      data: {
        returnedAt: new Date(),
        returnedBy: actor,
        returnReason: input.reason ?? null,
      },
    });

    if (marked.count === 0) {
      throw ApiError.conflict("Invoice has already been returned");
    }

    for (const item of invoice.items) {
      if (!item.inventoryId) continue;

      await tx.inventory.updateMany({
        where: { id: item.inventoryId },
        data: {
          quantity: { increment: item.quantity },
          status: "AVAILABLE",
        },
      });
    }

    return tx.invoice.findUniqueOrThrow({
      where: { id },
      include: { items: true },
    });
  });

  res.json(returned);
};

