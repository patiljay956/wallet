import type { Request, Response } from "express";
import rateLimit, { ipKeyGenerator, type Options } from "express-rate-limit";
import { securityLogger } from "../config/logger.js";
import { getClientInfo } from "../utils/client-info.js";

// Limits per IP (or per user for admin writes). Counts are kept in memory,
// which is right for one backend instance; several instances need a shared store.
// Each limit can be raised with its env var, e.g. for local test runs.
const fromEnv = (name: string, fallback: number) => Number(process.env[name]) || fallback;

const MESSAGE = "Too many requests. Please try again later.";

const limiter = (name: string, options: Partial<Options>) =>
  rateLimit({
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...options,
    handler: (req: Request, res: Response, _next, opts) => {
      securityLogger.warn(`Rate limit reached: ${name} on ${req.method} ${req.originalUrl.split("?", 1)[0]}`, {
        event: "rate_limit",
        limiter: name,
        requestId: res.locals.requestId,
        user: req.user ? { id: req.user.id, username: req.user.username } : null,
        ...getClientInfo(req),
      });
      res.locals.errorMessage = MESSAGE;
      res.status(opts.statusCode).json({ success: false, message: MESSAGE });
    },
  });

const ipKey = (req: Request) => ipKeyGenerator(req.ip ?? "unknown");

// Every /api request: RATE_LIMIT_PER_MINUTE per IP (default 300).
export const apiLimiter = limiter("api", {
  windowMs: 60_000,
  limit: fromEnv("RATE_LIMIT_PER_MINUTE", 300),
});

// Failed logins only, per IP and account: RATE_LIMIT_LOGIN per 15 minutes (default 10).
// The account lockout in the login handler adds a per-account limit on top.
export const loginLimiter = limiter("login", {
  windowMs: 15 * 60_000,
  limit: fromEnv("RATE_LIMIT_LOGIN", 10),
  skipSuccessfulRequests: true,
  keyGenerator: (req) =>
    `${ipKey(req)}:${String(req.body?.identifier ?? "").trim().toLowerCase()}`,
});

// Sign-ups: RATE_LIMIT_REGISTER per hour per IP (default 10).
export const registerLimiter = limiter("register", {
  windowMs: 60 * 60_000,
  limit: fromEnv("RATE_LIMIT_REGISTER", 10),
});

// Token refresh: RATE_LIMIT_REFRESH per minute per IP (default 30).
export const refreshLimiter = limiter("refresh", {
  windowMs: 60_000,
  limit: fromEnv("RATE_LIMIT_REFRESH", 30),
});

// Admin creates, updates, deletes and uploads: RATE_LIMIT_ADMIN_WRITES per
// minute per user (default 120). Reads are not counted. Use after requireAuth.
export const adminWriteLimiter = limiter("admin_writes", {
  windowMs: 60_000,
  limit: fromEnv("RATE_LIMIT_ADMIN_WRITES", 120),
  skip: (req) => req.method === "GET" || req.method === "HEAD",
  keyGenerator: (req) => req.user?.id ?? ipKey(req),
});
