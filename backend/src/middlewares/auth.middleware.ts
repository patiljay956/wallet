import type { RequestHandler } from "express";
import { prisma } from "../config/prisma.js";
import type { Role } from "../generated/prisma/enums.js";
import { ApiError } from "../utils/api-error.js";
import { verifyToken } from "../utils/jwt.js";

// Reads "Authorization: Bearer <token>" and loads the user on every request,
// so a role change, deactivation or delete takes effect immediately.
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;

  if (!token) throw new ApiError(401, "Authentication required");

  let payload: ReturnType<typeof verifyToken>;
  try {
    payload = verifyToken(token);
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }

  const user = await prisma.user.findFirst({
    where: { id: payload.sub, deletedAt: null },
  });

  if (!user) throw new ApiError(401, "Invalid or expired token");

  // Tokens issued before a password reset or "log out everywhere" no longer work.
  const issuedAt = payload.issuedAtMs ?? payload.iat * 1000;
  if (user.tokensValidAfter && issuedAt <= user.tokensValidAfter.getTime()) {
    throw new ApiError(401, "Session expired, please log in again");
  }

  if (user.status !== "ACTIVE") throw new ApiError(403, "Account is not active");

  req.user = user;
  next();
};

// Use after requireAuth.
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new ApiError(403, "You do not have access to this resource");
    }
    next();
  };

export const requireAdmin = requireRole("ADMIN", "SUPER_ADMIN");
export const requireSuperAdmin = requireRole("SUPER_ADMIN");
