import "dotenv/config";

import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required")
    .refine(
      (value) =>
        value.startsWith("postgresql://") || value.startsWith("postgres://"),
      "DATABASE_URL must be a PostgreSQL connection string",
    ),
  LOG_LEVEL: z
    .enum(["error", "warn", "info", "http", "verbose", "debug", "silly"])
    .default("info"),
  LOG_DIR: z.string().min(1).default("logs"),
  CORS_ORIGIN: z.string().default("*"),
  SELLER_COMPANY_NAME: z.string().min(1).default("Surgical Supplies Pvt. Ltd."),
  SELLER_ADDRESS: z.string().min(1).default("Kathmandu, Nepal"),
  SELLER_VAT_NUMBER: z
    .string()
    .optional()
    .transform((v) => v?.trim() || undefined),
  SELLER_PHONE: z
    .string()
    .optional()
    .transform((v) => v?.trim() || undefined),
  DEFAULT_VAT_PERCENT: z.coerce.number().min(0).max(100).default(13),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("\n");

  console.error(`Invalid environment configuration:\n${details}`);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
