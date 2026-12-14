import type { RequestHandler } from "express";

import { env } from "../config/env.js";
import { Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/api-error.js";
import { prisma } from "../lib/prisma.js";
import type { CreateInvoiceInput } from "../lib/validation/invoice.js";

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
 * Lists every invoice with its line items, newest first.
 */
export const listInvoices: RequestHandler = async (_req, res) => {
  const invoices = await prisma.invoice.findMany({
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });

  res.json(invoices);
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
 * DELETE /api/v1/invoices/:id
 */
export const deleteInvoice: RequestHandler = async (req, res) => {
  const { id } = req.params as { id: string };

  try {
    await prisma.invoice.delete({ where: { id } });
    res.status(204).end();
  } catch (error) {
    if (isPrismaError(error, "P2025")) {
      throw ApiError.notFound(`Invoice ${id} not found`);
    }

    throw error;
  }
};

