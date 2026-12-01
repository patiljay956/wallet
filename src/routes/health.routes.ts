import { Router } from "express";
import type { Request, Response } from "express";

import { prisma } from "../config/prisma.js";
import { appLogger } from "../config/logger.js";

const healthRouter = Router();

// GET /api/health
healthRouter.get("/", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV ?? "development",
  });
});

// GET /api/health/ready
healthRouter.get("/ready", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ready" });
  } catch {
    appLogger.warn("Database readiness check failed", { requestId: res.locals.requestId });
    res.status(503).json({ status: "unavailable" });
  }
});

export default healthRouter;
