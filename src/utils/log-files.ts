import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import zlib from "node:zlib";
import { LOGS_DIR, type LogStream } from "../config/logger.js";

// A day's files: "2026-10-23.log", size splits "2026-10-23.log.1", past days
// gzipped by the rotation ("2026-10-22.log.gz"), and crash files in the error stream.
export const filesForDate = (dir: string, date: string) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((name) => name.startsWith(`${date}.log`) || name.startsWith(`crashes-${date}.log`))
        .sort()
    : [];

export const readLines = (file: string) => {
  const raw = fs.createReadStream(file);
  return readline.createInterface({
    input: file.endsWith(".gz") ? raw.pipe(zlib.createGunzip()) : raw,
    crlfDelay: Infinity,
  });
};

type Entry = { status?: unknown; event?: unknown };
export type DayCounts = Record<string, number>;

// What each entry is counted as: api by status class ("4xx"), security by event.
const KEY_OF: Partial<Record<LogStream, (entry: Entry) => string | undefined>> = {
  api: (entry) => (typeof entry.status === "number" ? `${Math.floor(entry.status / 100)}xx` : undefined),
  security: (entry) => (typeof entry.event === "string" ? entry.event : undefined),
  error: () => "error",
};

// Past days' files no longer change, so their counts are read once.
const pastDays = new Map<string, DayCounts | null>();

const oldestDate = (dir: string) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .map((name) => /^(?:crashes-)?(\d{4}-\d{2}-\d{2})\.log/.exec(name)?.[1])
        .filter((date): date is string => Boolean(date))
        .sort()[0]
    : undefined;

const countEntries = async (stream: LogStream, dir: string, files: string[]) => {
  const keyOf = KEY_OF[stream] ?? (() => undefined);
  const counts: DayCounts = {};

  for (const name of files) {
    for await (const line of readLines(path.join(dir, name))) {
      if (!line) continue;
      let entry: Entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      counts.total = (counts.total ?? 0) + 1;
      const key = keyOf(entry);
      if (key) counts[key] = (counts[key] ?? 0) + 1;
    }
  }

  return counts;
};

// Entry counts of one day's log, e.g. { total: 40, "4xx": 12, "5xx": 1 }.
// null when that day is older than the oldest file kept (no data);
// {} for a kept day without a file (nothing was logged).
export const countLogDay = async (stream: LogStream, date: string): Promise<DayCounts | null> => {
  const memoKey = `${stream}:${date}`;
  const isPast = date < new Date().toLocaleDateString("en-CA");
  if (isPast && pastDays.has(memoKey)) return pastDays.get(memoKey)!;

  const dir = path.join(LOGS_DIR, stream);
  const files = filesForDate(dir, date);
  const oldest = files.length === 0 ? oldestDate(dir) : undefined;

  const counts =
    files.length > 0
      ? await countEntries(stream, dir, files)
      : isPast && (!oldest || date < oldest)
        ? null
        : {};

  if (isPast) pastDays.set(memoKey, counts);
  return counts;
};
