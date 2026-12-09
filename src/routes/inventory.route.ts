import { Router } from "express";

import {
  createInventory,
  deleteInventory,
  getCountryAnalytics,
  getInventoryById,
  listInventory,
  updateInventory,
} from "../controllers/inventory.controller.js";
import {
  CreateInventorySchema,
  InventoryIdParamsSchema,
  ListInventoryQuerySchema,
  UpdateInventorySchema,
} from "../lib/validation/inventory.js";
import { validate } from "../middleware/validate.js";

export const inventoryRouter = Router();

inventoryRouter.get(
  "/",
  validate({ query: ListInventoryQuerySchema }),
  listInventory,
);
inventoryRouter.get("/analytics/countries", getCountryAnalytics);

inventoryRouter.post(
  "/",
  validate({ body: CreateInventorySchema }),
  createInventory,
);

inventoryRouter.get(
  "/:id",
  validate({ params: InventoryIdParamsSchema }),
  getInventoryById,
);

inventoryRouter.patch(
  "/:id",
  validate({ params: InventoryIdParamsSchema, body: UpdateInventorySchema }),
  updateInventory,
);

inventoryRouter.delete(
  "/:id",
  validate({ params: InventoryIdParamsSchema }),
  deleteInventory,
);
