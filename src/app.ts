import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { adminRouter, authRouter, publicRouter, walletRouter } from "./routes/index.js";
import { requireAdmin, requireAuth } from "./middlewares/auth.middleware.js";
import { errorHandler, notFound } from "./middlewares/error.middleware.js";
import { requestLogger } from "./middlewares/request-logger.middleware.js";
import { auditTrail } from "./middlewares/audit.middleware.js";
import { adminWriteLimiter, apiLimiter } from "./middlewares/rate-limit.middleware.js";
import { allowAllOrigins, isAllowedOrigin } from "./config/cors.js";

const app = express();

// Behind nginx: trust one proxy hop so req.ip is the visitor's address.
const trustProxy = Number(process.env.TRUST_PROXY ?? 0);
if (!Number.isSafeInteger(trustProxy) || trustProxy < 0) {
  throw new Error("TRUST_PROXY must be a non-negative integer");
}
app.set("trust proxy", trustProxy);
app.use(requestLogger);

app.use(
  helmet({
    // JSON API: it serves no pages, scripts or frames of its own.
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
  })
);

app.use(
  cors({
    origin: allowAllOrigins
      ? "*"
      : (origin, callback) => {
          if (!origin || isAllowedOrigin(origin)) {
            callback(null, true);
          } else {
            // No CORS headers: the browser blocks it. An Error here would become a 500.
            callback(null, false);
          }
        },
    credentials: !allowAllOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "Idempotency-Key"],
    exposedHeaders: ["X-Request-Id", "Retry-After", "RateLimit", "RateLimit-Policy"],
  })
);

// Larger JSON bodies are rejected with 413 before they reach a route.
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT ?? "1mb" }));
app.use(cookieParser());
app.use("/api", apiLimiter);
app.use("/api/auth", authRouter);
app.use("/api/wallet", requireAuth, walletRouter);
app.use(
  "/api/admin",
  requireAuth,
  requireAdmin,
  adminWriteLimiter,
  auditTrail,
  adminRouter
);
app.use("/api", publicRouter);

app.get("/", (_req, res) => {
  res.json({
    name: "Assignment API",
    status: "running",
    version: process.env.npm_package_version ?? "1.0.0",
    endpoints: {
      health: "/api/health",
      auth: "/api/auth",
      wallet: "/api/wallet",
      admin: "/api/admin",
    },
  });
});

app.use(notFound);
app.use(errorHandler);

export default app;