import type { Request, Response } from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { ApiResponse } from "../utils/api-response.js";
import { searchAny } from "../utils/admin-list.js";
import { getPagination } from "../utils/pagination.js";
import { listAuditLogsQuerySchema } from "../validators/audit.validator.js";

// SUPER_ADMIN GET /api/admin/audit-logs — newest first.
// from/to are whole days (to is inclusive).
export const getAuditLogs = async (req: Request, res: Response) => {
  const { page, limit, userId, entity, entityId, action, from, to, search } =
    listAuditLogsQuerySchema.parse(req.query);

  const where: Prisma.AuditLogWhereInput = {
    ...(userId && { userId }),
    ...(entity && { entity }),
    ...(entityId && { entityId }),
    ...(action && { action }),
    ...((from || to) && {
      createdAt: {
        ...(from && { gte: new Date(`${from}T00:00:00.000Z`) }),
        ...(to && { lt: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + 86_400_000) }),
      },
    }),
    ...(search && { OR: searchAny(["username", "entityLabel", "path"], search) }),
  };

  const [logs, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return res.status(200).json({
    ...new ApiResponse(logs),
    pagination: getPagination(total, page, limit),
  });
};
