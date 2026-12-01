import { z } from "zod";
import { paginationQuery, searchField } from "./common.validator.js";

const dateField = z.iso.date({ error: "Must be a date like 2026-10-23" }).optional();

export const listAuditLogsQuerySchema = z.object({
  ...paginationQuery,
  limit: z.coerce.number().int().min(1).max(200).default(50),
  userId: z.uuid({ error: "Must be a valid UUID" }).optional(),
  entity: z.string().trim().max(50).optional(),
  entityId: z.string().trim().max(64).optional(),
  action: z.string().trim().max(30).optional(),
  from: dateField,
  to: dateField,
  search: searchField,
});
