import type { RequestHandler } from "express";

import { Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/api-error.js";
import { prisma } from "../lib/prisma.js";
import type {
  CreateInventoryInput,
  UpdateInventoryInput,
} from "../lib/validation/inventory.js";

function isPrismaError(error: unknown, code: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === code
  );
}

/**
 * GET /api/v1/inventory
 * Lists every inventory item, newest first.
 */
export const listInventory: RequestHandler = async (_req, res) => {
  const inventory = await prisma.inventory.findMany({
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
