import { config } from "dotenv";

const neonEnv: Record<string, string> = {};
config({ path: ["../.env.local", "../.env"], processEnv: neonEnv, quiet: true });

// Keep explicit deployment and test database URLs ahead of the linked Neon workspace.
if (!process.env.DATABASE_URL && neonEnv.DATABASE_URL) {
  process.env.DATABASE_URL = neonEnv.DATABASE_URL;
  if (neonEnv.DATABASE_URL_UNPOOLED) {
    process.env.DATABASE_URL_UNPOOLED ??= neonEnv.DATABASE_URL_UNPOOLED;
  }
}

config({ quiet: true });
