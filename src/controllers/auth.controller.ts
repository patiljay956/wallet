import type { Request, Response } from "express";
import { prisma } from "../config/prisma.js";
import { securityLogger } from "../config/logger.js";
import { isAllowedOrigin } from "../config/cors.js";
import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../utils/api-response.js";
import { getClientInfo } from "../utils/client-info.js";
import { recordAudit } from "../utils/audit.js";
import { accessTokenResponse } from "../utils/jwt.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import {
  REFRESH_COOKIE,
  clearRefreshCookie,
  hashToken,
  createRefreshToken,
  setRefreshCookie,
  revokeUserRefreshTokens,
} from "../utils/refresh-token.js";
import { assertEmailAndUsernameFree } from "./user.controller.js";
import { loginSchema, registerSchema } from "../validators/user.validator.js";

// Every LOGIN_MAX_ATTEMPTS failures in a row lock the account. The first lock
// lasts LOGIN_LOCK_BASE_MINUTES and each next one twice as long, up to
// LOGIN_LOCK_MAX_MINUTES: 1, 2, 4, 8, 16, 32, 60 minutes with the defaults.
const MAX_ATTEMPTS = Number(process.env.LOGIN_MAX_ATTEMPTS) || 5;
const LOCK_BASE_MINUTES = Number(process.env.LOGIN_LOCK_BASE_MINUTES) || 1;
const LOCK_MAX_MINUTES = Number(process.env.LOGIN_LOCK_MAX_MINUTES) || 60;

// A refresh token replaced less than this long ago is treated as a double
// submit (two tabs refreshing at once), not as a stolen token.
const REUSE_GRACE_MS = 30_000;

const INVALID_LOGIN = "Invalid username/email or password";
const SESSION_EXPIRED = "Session expired, please log in again";

const lockMinutesAfter = (failedCount: number) => {
  if (failedCount % MAX_ATTEMPTS !== 0) return 0;
  const lockNumber = failedCount / MAX_ATTEMPTS;
  return Math.min(LOCK_BASE_MINUTES * 2 ** (lockNumber - 1), LOCK_MAX_MINUTES);
};

const security = (req: Request, res: Response, event: string, message: string, extra = {}) =>
  securityLogger.warn(message, {
    event,
    requestId: res.locals.requestId,
    ...getClientInfo(req),
    ...extra,
  });

// Compared against when the user does not exist, so both cases take as long.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword("not-a-real-password"));

// The refresh cookie is sent automatically by the browser, so cookie-based
// endpoints also check where the request comes from.
const assertTrustedOrigin = (req: Request) => {
  const origin = req.get("origin");
  if (origin && !isAllowedOrigin(origin)) throw new ApiError(403, "Origin not allowed");
};

const sessionResponse = async (req: Request, res: Response, user: { id: string }) => {
  setRefreshCookie(res, await createRefreshToken(req, user.id));
  return accessTokenResponse(user.id);
};

// POST /api/auth/register — public sign-up, always role USER
export const register = async (req: Request, res: Response) => {
  assertTrustedOrigin(req);
  const { password, ...fields } = registerSchema.parse(req.body ?? {});

  await assertEmailAndUsernameFree(fields.email, fields.username);

  const user = await prisma.user.create({
    data: { ...fields, passwordHash: await hashPassword(password) },
  });

  return res
    .status(201)
    .json(
      new ApiResponse(
        { user, ...(await sessionResponse(req, res, user)) },
        "Registered successfully"
      )
    );
};

// POST /api/auth/login — identifier is a username or an email.
// Returns a short-lived access token and sets the refresh-token cookie.
export const login = async (req: Request, res: Response) => {
  assertTrustedOrigin(req);
  const { identifier, password } = loginSchema.parse(req.body ?? {});
  const now = new Date();

  const user = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      ...(identifier.includes("@") ? { email: identifier } : { username: identifier }),
    },
    omit: { passwordHash: false },
  });

  if (user?.lockedUntil && user.lockedUntil > now) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000);
    res.setHeader("Retry-After", Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000));
    security(req, res, "login_locked", `Login attempt on locked account ${user.username}`, {
      userId: user.id,
      lockedUntil: user.lockedUntil,
    });
    throw new ApiError(
      429,
      `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`
    );
  }

  const passwordOk = user
    ? await verifyPassword(password, user.passwordHash)
    : (await verifyPassword(password, await getDummyHash()), false);

  // Same message for unknown user and wrong password, so logins can't probe accounts.
  if (!user || !passwordOk) {
    if (user) {
      const { failedLoginCount, lockMinutes } = await prisma.$transaction(async (tx) => {
        const { failedLoginCount } = await tx.user.update({
          where: { id: user.id },
          data: { failedLoginCount: { increment: 1 } },
          select: { failedLoginCount: true },
        });
        const lockMinutes = lockMinutesAfter(failedLoginCount);
        if (lockMinutes > 0) {
          await tx.user.update({
            where: { id: user.id },
            data: { lockedUntil: new Date(Date.now() + lockMinutes * 60_000) },
          });
        }
        return { failedLoginCount, lockMinutes };
      });

      security(
        req,
        res,
        lockMinutes > 0 ? "account_locked" : "login_failed",
        lockMinutes > 0
          ? `Account ${user.username} locked for ${lockMinutes} min after ${failedLoginCount} failed logins`
          : `Failed login for ${user.username} (${failedLoginCount} in a row)`,
        { userId: user.id, failedLoginCount, lockMinutes }
      );
    } else {
      security(req, res, "login_failed", "Failed login for an unknown account", {
        identifier: identifier.slice(0, 255),
      });
    }

    throw new ApiError(401, INVALID_LOGIN);
  }

  if (user.status !== "ACTIVE") throw new ApiError(403, "Account is not active");

  // Default omit drops passwordHash from this result.
  const safeUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: now, failedLoginCount: 0, lockedUntil: null },
  });
  recordAudit(req, res, {
    action: "login",
    entity: "session",
    entityId: user.id,
    entityLabel: user.username,
    user: safeUser,
  });

  return res
    .status(200)
    .json(
      new ApiResponse(
        { user: safeUser, ...(await sessionResponse(req, res, user)) },
        "Logged in successfully"
      )
    );
};

// POST /api/auth/refresh — swaps the refresh cookie for a new one plus a new
// access token. A token that was already swapped is treated as stolen: every
// token of that login session is revoked.
export const refresh = async (req: Request, res: Response) => {
  assertTrustedOrigin(req);

  const token: unknown = req.cookies?.[REFRESH_COOKIE];
  if (typeof token !== "string" || !token) throw new ApiError(401, "Refresh token missing");

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  const now = Date.now();

  const fail = (message: string): never => {
    clearRefreshCookie(res);
    throw new ApiError(401, message);
  };

  if (!stored) return fail(SESSION_EXPIRED);

  if (stored.revokedAt) {
    if (stored.replacedById && now - stored.revokedAt.getTime() < REUSE_GRACE_MS) {
      throw new ApiError(409, "Token was just refreshed; use the newest one");
    }

    await prisma.refreshToken.updateMany({
      where: { familyId: stored.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    security(req, res, "refresh_reuse", `Reused refresh token for ${stored.user.username}; session revoked`, {
      userId: stored.userId,
      familyId: stored.familyId,
    });
    return fail(SESSION_EXPIRED);
  }

  const { user } = stored;
  if (stored.expiresAt.getTime() <= now || user.deletedAt || user.status !== "ACTIVE") {
    await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    return fail(SESSION_EXPIRED);
  }

  const next = await prisma.$transaction(async (tx) => {
    // A concurrent refresh must wait for this claim to commit.
    const claim = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claim.count === 0) return null;

    const session = await createRefreshToken(req, user.id, stored.familyId, tx);
    await tx.refreshToken.update({
      where: { id: stored.id },
      data: { replacedById: session.id },
    });
    return session;
  });

  if (!next) {
    const current = await prisma.refreshToken.findUnique({ where: { id: stored.id } });
    if (current?.replacedById) {
      throw new ApiError(409, "Token was just refreshed; use the newest one");
    }
    return fail(SESSION_EXPIRED);
  }

  setRefreshCookie(res, next);

  // passwordHash is already left out by the Prisma client's default omit.
  return res
    .status(200)
    .json(new ApiResponse({ user, ...accessTokenResponse(user.id) }, "Session refreshed"));
};

// POST /api/auth/logout — ends this browser's session.
export const logout = async (req: Request, res: Response) => {
  assertTrustedOrigin(req);

  const token: unknown = req.cookies?.[REFRESH_COOKIE];
  const stored =
    typeof token === "string" && token
      ? await prisma.refreshToken.findUnique({
          where: { tokenHash: hashToken(token) },
          include: { user: true },
        })
      : null;

  if (stored && !stored.revokedAt) {
    await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
  }

  clearRefreshCookie(res);
  recordAudit(req, res, {
    action: "logout",
    entity: "session",
    entityId: stored?.userId ?? null,
    entityLabel: stored?.user.username ?? null,
    user: stored?.user ?? null,
  });
  return res.status(200).json(new ApiResponse(null, "Logged out successfully"));
};

// POST /api/auth/logout-all — ends every session of the logged-in user,
// including access tokens already handed out.
export const logoutAll = async (req: Request, res: Response) => {
  const userId = req.user!.id;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { tokensValidAfter: new Date() } });
    await revokeUserRefreshTokens(userId, tx);
  });

  clearRefreshCookie(res);
  recordAudit(req, res, { action: "logout_all", entity: "session", entityId: userId });
  return res.status(200).json(new ApiResponse(null, "Logged out of every session"));
};

// GET /api/auth/me
export const me = async (req: Request, res: Response) =>
  res.status(200).json(new ApiResponse(req.user));
