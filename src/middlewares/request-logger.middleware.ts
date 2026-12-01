import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { apiLogger } from "../config/logger.js";
import { getClientInfo } from "../utils/client-info.js";
import { redact } from "../utils/redact.js";

// Share of plain public GET requests written to the api log (0 to 1).
// Writes, errors and admin requests are always written.
const SAMPLE_RATE = Math.min(Math.max(Number(process.env.LOG_SAMPLE_RATE ?? 0.1), 0), 1);
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
// Health checks (Docker hits "/" every 30 s) would only add noise.
const SKIP_PATHS = new Set(["/", "/api/health"]);
const REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;
const MAX_BODY_CHARS = 4000;

const shouldLog = (method: string, status: number, role: string | undefined) =>
  WRITE_METHODS.has(method) ||
  status >= 400 ||
  role === "ADMIN" ||
  role === "SUPER_ADMIN" ||
  Math.random() < SAMPLE_RATE;

// Body without secrets; uploads are listed by name, type and size only.
const loggableBody = (body: unknown) => {
  if (!body || typeof body !== "object" || Object.keys(body).length === 0) return undefined;

  const safe = redact(body);
  const text = JSON.stringify(safe);

  return text.length > MAX_BODY_CHARS
    ? `${text.slice(0, MAX_BODY_CHARS)}… (${text.length} chars)`
    : safe;
};

const uploadedFiles = (files: Express.Request["files"], file?: Express.Multer.File) => {
  const list = [
    ...(file ? [file] : []),
    ...(files ? (Array.isArray(files) ? files : Object.values(files).flat()) : []),
  ];

  return list.length > 0
    ? list.map((item) => ({
        field: item.fieldname,
        name: item.originalname,
        type: item.mimetype,
        size: item.size,
      }))
    : undefined;
};

// Gives every request an id (X-Request-Id, reused when the client sends a
// valid one) and writes one api log line when the response is finished.
export const requestLogger: RequestHandler = (req, res, next) => {
  const incoming = req.get("x-request-id");
  const requestId = incoming && REQUEST_ID.test(incoming) ? incoming : randomUUID();
  const startedAt = process.hrtime.bigint();

  res.locals.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  res.on("finish", () => {
    const path = req.originalUrl.split("?")[0] ?? req.originalUrl;
    if (req.method === "OPTIONS" || SKIP_PATHS.has(path)) return;

    const status = res.statusCode;
    if (!shouldLog(req.method, status, req.user?.role)) return;

    const durationMs = Math.round(Number(process.hrtime.bigint() - startedAt) / 1e4) / 100;
    const user = req.user
      ? { id: req.user.id, username: req.user.username, role: req.user.role }
      : null;

    apiLogger.log(
      status >= 500 ? "error" : status >= 400 ? "warn" : "info",
      `${req.method} ${path} ${status} ${durationMs}ms ${req.ip ?? "-"} ${user?.username ?? "guest"}`,
      {
        requestId,
        method: req.method,
        path,
        query: Object.keys(req.query).length > 0 ? redact(req.query) : undefined,
        status,
        durationMs,
        responseBytes: Number(res.getHeader("content-length")) || undefined,
        user,
        ...getClientInfo(req),
        referer: req.get("referer")?.split(/[?#]/, 1)[0],
        origin: req.get("origin") ?? undefined,
        body: WRITE_METHODS.has(req.method) && !path.startsWith("/api/auth/")
          ? loggableBody(req.body)
          : undefined,
        files: uploadedFiles(req.files, req.file),
        error: res.locals.errorMessage,
      }
    );
  });

  next();
};
