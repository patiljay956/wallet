import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { CookieOptions, Request, Response } from "express";
import { prisma } from "../config/prisma.js";

// The refresh token lives only in an httpOnly cookie (scripts cannot read it)
// sent to /api/auth. Over plain HTTP set COOKIE_SECURE=false, or browsers drop it.
export const REFRESH_COOKIE = "assignment_refresh";
const TTL_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 30;
const COOKIE_SECURE =
  (process.env.COOKIE_SECURE ?? (process.env.NODE_ENV === "production" ? "true" : "false")) ===
  "true";

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: COOKIE_SECURE,
  sameSite: "lax",
  path: "/api/auth",
};

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

// Store only the token hash. Send the cookie after the database write commits.
export const createRefreshToken = async (
  req: Request,
  userId: string,
  familyId: string = randomUUID(),
  db: Pick<typeof prisma, "refreshToken"> = prisma
) => {
  const token = randomBytes(48).toString("base64url");
  const expiresAt = new Date(Date.now() + TTL_DAYS * 24 * 60 * 60 * 1000);

  const record = await db.refreshToken.create({
    data: {
      userId,
      familyId,
      tokenHash: hashToken(token),
      expiresAt,
      ip: req.ip?.slice(0, 64) ?? null,
      userAgent: req.get("user-agent")?.slice(0, 500) ?? null,
    },
  });

  return { id: record.id, token, expiresAt };
};

export const setRefreshCookie = (res: Response, session: { token: string; expiresAt: Date }) =>
  res.cookie(REFRESH_COOKIE, session.token, { ...cookieOptions, expires: session.expiresAt });

export const clearRefreshCookie = (res: Response) =>
  res.clearCookie(REFRESH_COOKIE, cookieOptions);

// Ends every session of a user (password reset, deactivation, delete, logout everywhere).
export const revokeUserRefreshTokens = (userId: string, db: Pick<typeof prisma, "refreshToken"> = prisma) =>
  db.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
