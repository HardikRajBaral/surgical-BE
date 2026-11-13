import { Router } from "express";

import { inventoryRouter } from "./inventory.route.js";

/**
 * Business API, mounted at `/api/v1`.
 *
 * Operational endpoints (health/liveness) intentionally live outside this
 * router at the unversioned `/health` paths in `src/app.ts`.
 */
export const apiRouter = Router();

apiRouter.use("/inventory", inventoryRouter);
