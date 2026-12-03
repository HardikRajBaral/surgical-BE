import { Router } from "express";

import {
  createInvoice,
  deleteInvoice,
  getInvoiceById,
  listInvoices,
} from "../controllers/invoice.controller.js";
import {
  CreateInvoiceSchema,
  InvoiceIdParamsSchema,
} from "../lib/validation/invoice.js";
import { validate } from "../middleware/validate.js";

export const invoiceRouter = Router();

invoiceRouter.get("/", listInvoices);

invoiceRouter.post(
  "/",
  validate({ body: CreateInvoiceSchema }),
  createInvoice,
);

invoiceRouter.get(
  "/:id",
  validate({ params: InvoiceIdParamsSchema }),
  getInvoiceById,
);

invoiceRouter.delete(
  "/:id",
  validate({ params: InvoiceIdParamsSchema }),
  deleteInvoice,
);

