import type { ErrorRequestHandler, RequestHandler } from "express";
import multer from "multer";
import { ZodError } from "zod";
import { Prisma } from "../generated/prisma/client.js";
import { appLogger } from "../config/logger.js";
import { ApiError } from "../utils/api-error.js";

export const notFound: RequestHandler = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl.split("?", 1)[0]}`));
};

// body-parser errors (bad JSON, body too large) carry a 4xx `status`.
const isClientHttpError = (
  error: unknown
): error is Error & { status: number } => {
  const status = (error as { status?: unknown } | null)?.status;
  return (
    error instanceof Error &&
    typeof status === "number" &&
    status >= 400 &&
    status < 500
  );
};

const toApiError = (error: unknown): ApiError => {
  if (error instanceof ApiError) return error;

  if (error instanceof ZodError) {
    const issues = error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    const first = issues[0];
    const message = !first
      ? "Invalid request"
      : first.path
        ? `${first.path}: ${first.message}`
        : first.message;

    return new ApiError(400, message, issues);
  }

  if (error instanceof multer.MulterError) {
    return new ApiError(400, error.message);
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return new ApiError(409, "Resource already exists");
    if (error.code === "P2025") return new ApiError(404, "Resource not found");
    if (error.code === "P2003") {
      return new ApiError(409, "Resource is still referenced by other records");
    }
  }

  if (isClientHttpError(error)) return new ApiError(error.status, error.message);

  return new ApiError(500, "Internal server error");
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const apiError = toApiError(error);

  // The request logger adds this message to the request's log line.
  res.locals.errorMessage = apiError.message;

  if (apiError.statusCode >= 500) {
    appLogger.error(`Unhandled error on ${req.method} ${req.originalUrl.split("?", 1)[0]}`, {
      requestId: res.locals.requestId,
      error: error instanceof Error ? { message: error.message, stack: error.stack } : error,
    });
  }

  res.status(apiError.statusCode).json({
    success: false,
    message: apiError.message,
    ...(apiError.details !== undefined && { details: apiError.details }),
  });
};
