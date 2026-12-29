import { PrismaClient } from "@prisma/client";
export const prisma = new PrismaClient();
// JSON-safe serialization (BigInt / Decimal)
export const ser = (x: any): any => JSON.parse(JSON.stringify(x, (_, v) =>
  typeof v === "bigint" ? Number(v) : v?.constructor?.name === "Decimal" || v?.d && v?.s !== undefined && typeof v?.toNumber === "function" ? v.toNumber() : v));
