import { env } from "../config/env.js";
import { hashPassword } from "./auth.js";
import { prisma } from "./prisma.js";

/**
 * Upserts the configured env user (`AUTH_USERNAME` / `AUTH_PASSWORD`) into `users`.
 */
export async function seedAuthUser(): Promise<{
  id: string;
  username: string;
}> {
  const passwordHash = await hashPassword(env.AUTH_PASSWORD);

  const user = await prisma.user.upsert({
    where: { username: env.AUTH_USERNAME },
    update: { passwordHash },
    create: {
      username: env.AUTH_USERNAME,
      passwordHash,
    },
    select: {
      id: true,
      username: true,
    },
  });

  return user;
}

