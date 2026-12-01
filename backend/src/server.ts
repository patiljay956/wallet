import "dotenv/config";
import app from "./app.js";
import { prisma } from "./config/prisma.js";
import { appLogger, LOGS_DIR } from "./config/logger.js";

const PORT = Number(process.env.PORT) || 5000;

const server = app.listen(PORT, () => {
  appLogger.info(`Server running at http://localhost:${PORT}`, {
    port: PORT,
    nodeVersion: process.version,
    env: process.env.NODE_ENV ?? "development",
    logsDir: LOGS_DIR,
  });
});

// Docker stop / Ctrl+C: finish open requests, close the DB pool, then exit.
const shutdown = (signal: string) => {
  appLogger.info(`${signal} received, shutting down`);
  server.close(async () => {
    await prisma.$disconnect();
    appLogger.info("Server stopped");
    process.exit(0);
  });
  // Do not hang forever on keep-alive connections.
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
