
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

// Adapter owns the pool, so prisma.$disconnect() closes it.
const adapter = new PrismaPg({
  connectionString: databaseUrl,
  connectionTimeoutMillis: 3_000,
});

// passwordHash is never returned unless a query asks for it with
// `omit: { passwordHash: false }` (only login does).
export const prisma = new PrismaClient({
  adapter,
  omit: { user: { passwordHash: true } },
});
