import fs from "node:fs";
import path from "node:path";
import winston from "winston";
import DailyRotateFile from "winston-daily-rotate-file";
import Transport from "winston-transport";

// Log files: LOGS_DIR/<stream>/YYYY-MM-DD.log, one JSON object per line.
//   app       server start/stop, background and system messages
//   api       requests (writes, errors and admin requests always; other GETs sampled)
//   error     every error-level entry from any stream; crashes in crashes-YYYY-MM-DD.log
//   security  failed logins, lockouts, rate limits, refresh-token reuse
// Past days are gzipped; files older than LOG_RETENTION_DAYS are deleted.
// Docker: mount a volume at /app/logs and set LOGS_DIR=/app/logs.
export const LOGS_DIR = path.resolve(process.env.LOGS_DIR ?? path.join(process.cwd(), "logs"));
export const LOG_STREAMS = ["app", "api", "error", "security"] as const;
export type LogStream = (typeof LOG_STREAMS)[number];

const RETENTION_DAYS = Number(process.env.LOG_RETENTION_DAYS) || 90;
const LEVEL = process.env.LOG_LEVEL ?? "info";
const TO_CONSOLE = process.env.LOG_TO_CONSOLE !== "false";
const PRETTY_CONSOLE = process.env.NODE_ENV !== "production";

for (const stream of LOG_STREAMS) {
  fs.mkdirSync(path.join(LOGS_DIR, stream), { recursive: true });
}

const jsonFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

const dailyFile = (stream: LogStream, prefix = "") =>
  new DailyRotateFile({
    dirname: path.join(LOGS_DIR, stream),
    filename: `${prefix}%DATE%.log`,
    datePattern: "YYYY-MM-DD",
    zippedArchive: true,
    maxSize: "100m",
    maxFiles: `${RETENTION_DAYS}d`,
    format: jsonFormat,
  });

// Development: one short coloured line. Production: the JSON line (for docker logs).
const consoleTransport = () =>
  new winston.transports.Console({
    format: PRETTY_CONSOLE
      ? winston.format.combine(
          winston.format.colorize(),
          winston.format.timestamp({ format: "HH:mm:ss" }),
          winston.format.printf(({ timestamp, level, message, stream }) =>
            `${timestamp} ${level} [${stream}] ${message}`
          )
        )
      : jsonFormat,
  });

// The only writer of error/YYYY-MM-DD.log, so one rotator owns that file.
const errorLogger = winston.createLogger({ level: "error", transports: [dailyFile("error")] });

// Passes a logger's error-level entries on to the error stream.
class ToErrorStream extends Transport {
  override log(info: Record<string, unknown>, callback: () => void) {
    errorLogger.log(info as winston.LogEntry);
    callback();
  }
}

const createStreamLogger = (stream: LogStream) =>
  winston.createLogger({
    level: LEVEL,
    defaultMeta: { stream },
    transports: [
      dailyFile(stream),
      new ToErrorStream({ level: "error" }),
      ...(TO_CONSOLE ? [consoleTransport()] : []),
    ],
  });

export const appLogger = createStreamLogger("app");
export const apiLogger = createStreamLogger("api");
export const securityLogger = createStreamLogger("security");

// Crashes and unhandled promise rejections are written before the process
// exits on a crash (Docker restarts it).
const crashFile = () => dailyFile("error", "crashes-");
appLogger.exceptions.handle(crashFile(), ...(TO_CONSOLE ? [consoleTransport()] : []));
appLogger.rejections.handle(crashFile(), ...(TO_CONSOLE ? [consoleTransport()] : []));
