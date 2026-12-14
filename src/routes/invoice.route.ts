import { Router } from "express";

import {
  createInvoice,
  getInvoiceById,
  listInvoices,
  listTrashedInvoices,
  restoreInvoice,
  returnInvoice,
  trashInvoice,
} from "../controllers/invoice.controller.js";
import {
  CreateInvoiceSchema,
  InvoiceIdParamsSchema,
  ReturnInvoiceSchema,
  TrashInvoiceSchema,
} from "../lib/validation/invoice.js";
import { validate } from "../middleware/validate.js";
import { requireAuth } from "../middleware/require-auth.js";

export const invoiceRouter = Router();

invoiceRouter.use(requireAuth);

invoiceRouter.get("/", listInvoices);

invoiceRouter.post(
  "/",
  validate({ body: CreateInvoiceSchema }),
  createInvoice,
);

// Keep `/trash` before `/:id` so it is not parsed as an invoice id.
invoiceRouter.get("/trash", listTrashedInvoices);

invoiceRouter.post(
  "/:id/trash",
  validate({ params: InvoiceIdParamsSchema, body: TrashInvoiceSchema }),
  trashInvoice,
);

invoiceRouter.post(
  "/:id/restore",
  validate({ params: InvoiceIdParamsSchema }),
  restoreInvoice,
);

invoiceRouter.post(
  "/:id/return",
  validate({ params: InvoiceIdParamsSchema, body: ReturnInvoiceSchema }),
  returnInvoice,
);

invoiceRouter.get(
  "/:id",
  validate({ params: InvoiceIdParamsSchema }),
  getInvoiceById,
);

