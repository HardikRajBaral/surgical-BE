import { seedAuthUser } from "../src/lib/seed-auth.js";
import { logger } from "../src/lib/logger.js";
import { prisma } from "../src/lib/prisma.js";

async function main(): Promise<void> {
  const user = await seedAuthUser();
  logger.info(`Seeded auth user "${user.username}"`);
}

main()
  .catch((error: unknown) => {
    logger.error("Seeding failed", { error });
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
