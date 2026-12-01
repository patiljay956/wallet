import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import { LOGS_DIR } from "../config/logger.js";
import { ApiResponse } from "../utils/api-response.js";
import { getPagination } from "../utils/pagination.js";
import { filesForDate, readLines } from "../utils/log-files.js";
import { listLogsQuerySchema, logStreamQuerySchema } from "../validators/log.validator.js";

// Matches are collected newest-last while reading; only the latest ones are kept.
const MAX_MATCHES = 20_000;

type LogEntry = Record<string, unknown> & {
  level?: string;
  message?: string;
  method?: string;
  status?: number;
  ip?: string;
  event?: string;
  user?: { id?: string } | null;
  userId?: string;
};

// SUPER_ADMIN GET /api/admin/logs/files?stream=api — files kept for a stream, newest first.
export const getLogFiles = async (req: Request, res: Response) => {
  const { stream } = logStreamQuerySchema.parse(req.query);
  const dir = path.join(LOGS_DIR, stream);

  const files = fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((name) => /^(crashes-)?\d{4}-\d{2}-\d{2}\.log/.test(name))
        .map((name) => ({
          name,
          date: name.replace(/^crashes-/, "").slice(0, 10),
          compressed: name.endsWith(".gz"),
          sizeBytes: fs.statSync(path.join(dir, name)).size,
        }))
        .sort((a, b) => b.name.localeCompare(a.name))
    : [];

  return res.status(200).json(new ApiResponse({ stream, files }));
};

// SUPER_ADMIN GET /api/admin/logs?stream=api&date=2026-10-23&status=4xx&…
// Entries of one day, newest first, filtered and paged.
export const getLogs = async (req: Request, res: Response) => {
  const { stream, date, page, limit, level, method, status, userId, ip, event, search } =
    listLogsQuerySchema.parse(req.query);
  const dir = path.join(LOGS_DIR, stream);
  const needle = search?.toLowerCase();
  const statusPattern = status ? new RegExp(`^${status.toLowerCase().replace(/x/g, "\\d")}$`) : null;

  const matches: LogEntry[] = [];

  for (const name of filesForDate(dir, date)) {
    for await (const line of readLines(path.join(dir, name))) {
      if (!line) continue;

      let entry: LogEntry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }

      if (level && entry.level !== level) continue;
      if (method && entry.method !== method) continue;
      if (statusPattern && !statusPattern.test(String(entry.status ?? ""))) continue;
      if (userId && entry.user?.id !== userId && entry.userId !== userId) continue;
      if (ip && entry.ip !== ip) continue;
      if (event && entry.event !== event) continue;
      if (needle && !line.toLowerCase().includes(needle)) continue;

      matches.push(entry);
      if (matches.length > MAX_MATCHES) matches.shift();
    }
  }

  matches.reverse();

  return res.status(200).json({
    ...new ApiResponse(matches.slice((page - 1) * limit, page * limit)),
    pagination: getPagination(matches.length, page, limit),
  });
};
