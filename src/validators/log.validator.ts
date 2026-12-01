import { z } from "zod";
import { LOG_STREAMS } from "../config/logger.js";
import { searchField } from "./common.validator.js";

// Log files are named by the server's local date.
const today = () => new Date().toLocaleDateString("en-CA");

export const logStreamQuerySchema = z.object({
  stream: z.enum(LOG_STREAMS, { error: `Must be one of: ${LOG_STREAMS.join(", ")}` }).default("api"),
});

export const listLogsQuerySchema = logStreamQuerySchema.extend({
  date: z.iso.date({ error: "Must be a date like 2026-10-23" }).default(today),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  level: z.enum(["error", "warn", "info", "debug"]).optional(),
  method: z
    .string()
    .trim()
    .toUpperCase()
    .optional(),
  // Exact (404) or a class (4xx)
  status: z
    .string()
    .trim()
    .regex(/^[1-5](\d\d|xx)$/i, "Must be a status like 404 or 4xx")
    .optional(),
  userId: z.uuid({ error: "Must be a valid UUID" }).optional(),
  ip: z.string().trim().max(64).optional(),
  event: z.string().trim().max(50).optional(),
  search: searchField,
});
