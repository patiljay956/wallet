import type { Request, Response } from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { appLogger } from "../config/logger.js";
import { redact } from "./redact.js";

export type AuditEntry = {
  action: string;
  entity: string;
  entityId?: string | null;
  entityLabel?: string | null;
  changes?: unknown;
  // For login, where req.user is not set yet.
  user?: { id: string; username: string; role: Prisma.AuditLogCreateInput["role"] } | null;
};

// Writes one audit row. Never fails the request: a write error goes to the app log.
export const recordAudit = (req: Request, res: Response, entry: AuditEntry) => {
  const user = entry.user ?? req.user ?? null;

  prisma.auditLog
    .create({
      data: {
        userId: user?.id ?? null,
        username: user?.username ?? null,
        role: user?.role ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId?.slice(0, 64) ?? null,
        entityLabel: entry.entityLabel?.slice(0, 255) ?? null,
        method: req.method,
        path: req.originalUrl.split("?")[0]!.slice(0, 500),
        status: res.statusCode,
        changes: (entry.changes as Prisma.InputJsonValue | undefined) ?? undefined,
        ip: req.ip?.slice(0, 64) ?? null,
        userAgent: req.get("user-agent")?.slice(0, 500) ?? null,
        requestId: res.locals.requestId ?? null,
      },
    })
    .catch((error: unknown) =>
      appLogger.error("Audit log write failed", { requestId: res.locals.requestId, error })
    );
};

// Request body as stored in the audit row: secrets masked, long values cut,
// uploads listed by name and size.
export const auditChanges = (req: Request) => {
  const files = [
    ...(req.file ? [req.file] : []),
    ...(req.files ? (Array.isArray(req.files) ? req.files : Object.values(req.files).flat()) : []),
  ].map((file) => ({ field: file.fieldname, name: file.originalname, size: file.size }));

  const body = req.body && Object.keys(req.body).length > 0 ? redact(req.body) : undefined;

  return body || files.length > 0
    ? { ...(body as object | undefined), ...(files.length > 0 && { files }) }
    : undefined;
};
