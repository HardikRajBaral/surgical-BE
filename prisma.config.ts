import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Read the URL directly instead of using env() so commands like
    // `prisma generate` still work when DATABASE_URL is not set.
    url: process.env.DATABASE_URL ?? "",
  },
});
