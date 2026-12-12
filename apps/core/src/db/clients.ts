import "dotenv/config";

import { env } from "@/env.js";
import { Prisma, PrismaClient } from "@/generated/prisma/client.js";

import { PrismaPg } from "@prisma/adapter-pg";

// Shared Prisma singleton — import `prisma` from here instead of creating new clients
const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
});

export const prisma = new PrismaClient({ adapter });

// True for a unique-constraint violation (P2002) — the only Prisma error code the app
// branches on. Use this instead of hand-checking instanceof + code at each call site.
export function isUniqueViolation(e: unknown): boolean {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002"
  );
}
