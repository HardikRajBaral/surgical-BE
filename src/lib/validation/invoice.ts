import { z } from "zod";

export const CUSTOMER_TYPES = [
  "Retailer",
  "Dealer",
  "Wholesaler",
  "Distributor",
  "Hospital",
  "Clinic",
  "Pharmacy",
  "Other",
] as const;

export const InvoiceItemInputSchema = z.object({
  inventoryId: z.string().cuid("Invalid inventory id"),
  quantity: z.int().positive("Quantity must be at least 1"),
});

// Used for POST /api/v1/invoices — totals and seller details are computed on the backend
export const CreateInvoiceSchema = z.object({
  invoiceNumber: z.string().trim().min(1, "Invoice number is required"),
  customerName: z.string().trim().min(1, "Buyer name is required"),
  companyName: z.string().trim().min(1, "Buyer company name is required"),
  customerType: z.enum(CUSTOMER_TYPES).optional().default("Retailer"),
  customerAddress: z
    .string()
    .trim()
    .max(500, "Buyer address is too long")
    .optional()
    .transform((value) => value || undefined),
  vatNumber: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  vatRate: z
    .number()
    .min(0, "VAT percentage cannot be negative")
    .max(100, "VAT percentage cannot exceed 100")
    .optional(),
  items: z
    .array(InvoiceItemInputSchema)
    .min(1, "At least one product is required"),
});

export const InvoiceIdParamsSchema = z.object({
  id: z.string().cuid("Invalid invoice id"),
});

export const TrashInvoiceSchema = z.object({
  password: z.string().min(1, "Password is required"),
  reason: z
    .string()
    .trim()
    .max(500, "Reason is too long")
    .optional()
    .transform((value) => value || undefined),
});

export const ReturnInvoiceSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(500, "Reason is too long")
    .optional()
    .transform((value) => value || undefined),
});

export type CreateInvoiceInput = z.infer<typeof CreateInvoiceSchema>;
export type InvoiceItemInput = z.infer<typeof InvoiceItemInputSchema>;
export type TrashInvoiceInput = z.infer<typeof TrashInvoiceSchema>;
export type ReturnInvoiceInput = z.infer<typeof ReturnInvoiceSchema>;

