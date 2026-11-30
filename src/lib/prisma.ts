import { PrismaClient } from "@prisma/client";

/**
 * В dev-режиме Next.js перезагружает модули при каждом изменении. Без
 * глобального кеша каждый reload создавал бы новое подключение к SQLite.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
