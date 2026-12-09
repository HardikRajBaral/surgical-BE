import { z } from "zod";

// Mirrors the Prisma Status enum
export const StatusSchema = z.enum(["AVAILABLE", "OUT_OF_STOCK"]);

// Used for POST /api/v1/inventory — fields the client must supply
export const CreateInventorySchema = z.object({
  productName: z.string().min(1, "Product name is required"),
  code: z.string().min(1, "Product code is required").toUpperCase(),
  country: z.string().trim().min(1, "Import country is required"),
  quantity: z.int().nonnegative("Quantity must be 0 or greater"),
  price: z.number().nonnegative("Price must be 0 or greater"),
  status: StatusSchema,
});

// Route parameter for endpoints targeting a single item
export const InventoryIdParamsSchema = z.object({
  id: z.string().cuid("Invalid inventory id"),
});

// Used for PATCH /api/v1/inventory/:id — every field is optional
export const UpdateInventorySchema = CreateInventorySchema.partial();

// Query parameters for GET /api/v1/inventory
export const ListInventoryQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  status: StatusSchema.optional(),
  country: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
});

// Full inventory shape including DB-generated fields (useful for API responses)
export const InventorySchema = CreateInventorySchema.extend({
  id: z.string().cuid(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

// Inferred TypeScript types
export type CreateInventoryInput = z.infer<typeof CreateInventorySchema>;
export type UpdateInventoryInput = z.infer<typeof UpdateInventorySchema>;
export type ListInventoryQuery = z.infer<typeof ListInventoryQuerySchema>;
export type InventoryResponse = z.infer<typeof InventorySchema>;

