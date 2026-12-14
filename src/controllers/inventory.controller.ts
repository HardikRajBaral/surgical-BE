import type { RequestHandler } from "express";

import { Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/api-error.js";
import { prisma } from "../lib/prisma.js";
import type {
  CreateInventoryInput,
  ListInventoryQuery,
  UpdateInventoryInput,
} from "../lib/validation/inventory.js";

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
 * GET /api/v1/inventory/analytics/countries
 * Aggregates inventory stock, valuation, and billed sales by import country.
 */
export const getCountryAnalytics: RequestHandler = async (_req, res) => {
  const items = await prisma.inventory.findMany({
    include: {
      invoiceItems: {
        where: {
          invoice: {
            trashedAt: null,
            returnedAt: null,
          },
        },
        select: {
          quantity: true,
          lineTotal: true,
        },
      },
    },
  });

  const byCountry = new Map<
    string,
    {
      country: string;
      skuCount: number;
      availableCount: number;
      outOfStockCount: number;
      totalUnits: number;
      stockValue: number;
      unitsSold: number;
      salesRevenue: number;
    }
  >();

  for (const item of items) {
    const country = item.country.trim() || "Unknown";
    const entry = byCountry.get(country) ?? {
      country,
      skuCount: 0,
      availableCount: 0,
      outOfStockCount: 0,
      totalUnits: 0,
      stockValue: 0,
      unitsSold: 0,
      salesRevenue: 0,
    };

    entry.skuCount += 1;
    if (item.status === "AVAILABLE" && item.quantity > 0) {
      entry.availableCount += 1;
    } else {
      entry.outOfStockCount += 1;
    }
    entry.totalUnits += item.quantity;
    entry.stockValue = round2(entry.stockValue + item.price * item.quantity);

    for (const sold of item.invoiceItems) {
      entry.unitsSold += sold.quantity;
      entry.salesRevenue = round2(entry.salesRevenue + sold.lineTotal);
    }

    byCountry.set(country, entry);
  }

  const summary = [...byCountry.values()].sort(
    (a, b) => b.stockValue - a.stockValue || b.skuCount - a.skuCount,
  );

  res.json(summary);
};

/**
 * GET /api/v1/inventory
 * Lists inventory items (newest first), optionally filtered by search, status, or country.
 */
export const listInventory: RequestHandler = async (req, res) => {
  const { search, status, country } = req.query as ListInventoryQuery;

  const where: Prisma.InventoryWhereInput = {
    ...(status ? { status } : {}),
    ...(country ? { country: { equals: country, mode: "insensitive" } } : {}),
    ...(search
      ? {
          OR: [
            { productName: { contains: search, mode: "insensitive" } },
            { code: { contains: search, mode: "insensitive" } },
            { country: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const inventory = await prisma.inventory.findMany({
    where,
    orderBy: { createdAt: "desc" },
  });

  res.json(inventory);
};

/**
 * GET /api/v1/inventory/:id
 */
export const getInventoryById: RequestHandler = async (req, res) => {
  const { id } = req.params as { id: string };

  const item = await prisma.inventory.findUnique({ where: { id } });

  if (!item) {
    throw ApiError.notFound(`Inventory item ${id} not found`);
  }

  res.json(item);
};

/**
 * POST /api/v1/inventory
 * Body has already been validated and coerced by the `validate` middleware.
 */
export const createInventory: RequestHandler = async (req, res) => {
  const input = req.body as CreateInventoryInput;

  try {
    const item = await prisma.inventory.create({ data: input });
    res.status(201).json(item);
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      throw ApiError.conflict(
        `Inventory item with code "${input.code}" already exists`,
      );
    }

    throw error;
  }
};

/**
 * PATCH /api/v1/inventory/:id
 */
export const updateInventory: RequestHandler = async (req, res) => {
  const { id } = req.params as { id: string };
  const input = req.body as UpdateInventoryInput;

  try {
    const item = await prisma.inventory.update({
      where: { id },
      data: input,
    });

    res.json(item);
  } catch (error) {
    if (isPrismaError(error, "P2025")) {
      throw ApiError.notFound(`Inventory item ${id} not found`);
    }

    if (isPrismaError(error, "P2002")) {
      throw ApiError.conflict(
        `Inventory item with code "${input.code}" already exists`,
      );
    }

    throw error;
  }
};

/**
 * DELETE /api/v1/inventory/:id
 */
export const deleteInventory: RequestHandler = async (req, res) => {
  const { id } = req.params as { id: string };

  try {
    await prisma.inventory.delete({ where: { id } });
    res.status(204).end();
  } catch (error) {
    if (isPrismaError(error, "P2025")) {
      throw ApiError.notFound(`Inventory item ${id} not found`);
    }

    if (isPrismaError(error, "P2003")) {
      throw ApiError.conflict(
        "Cannot delete inventory item because it is referenced by other records",
      );
    }

    throw error;
  }
};
