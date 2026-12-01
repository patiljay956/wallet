import type { Request, Response } from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../utils/api-response.js";
import { deletedFilter, nullsLast, searchAny } from "../utils/admin-list.js";
import { getPagination } from "../utils/pagination.js";
import { hashPassword } from "../utils/password.js";
import { revokeUserRefreshTokens } from "../utils/refresh-token.js";
import { freeUniqueValue } from "../utils/soft-delete.js";
import type { SortOrder } from "../validators/common.validator.js";
import {
  type AdminUserSortField,
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  userIdParamsSchema,
} from "../validators/user.validator.js";

// Friendly 409 instead of the generic one from the unique index.
export const assertEmailAndUsernameFree = async (
  email?: string,
  username?: string,
  excludeId?: string
) => {
  if (!email && !username) return;

  const taken = await prisma.user.findFirst({
    where: {
      ...(excludeId && { id: { not: excludeId } }),
      OR: [...(email ? [{ email }] : []), ...(username ? [{ username }] : [])],
    },
    select: { email: true },
  });

  if (taken) {
    throw new ApiError(
      409,
      taken.email === email ? "Email is already registered" : "Username is already taken"
    );
  }
};

const findUserOrThrow = async (id: string) => {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.deletedAt !== null) throw new ApiError(404, "User not found");
  return user;
};

const USER_ORDER: Record<
  AdminUserSortField,
  (sort: SortOrder) => Prisma.UserOrderByWithRelationInput
> = {
  name: (sort) => ({ name: sort }),
  username: (sort) => ({ username: sort }),
  email: (sort) => ({ email: sort }),
  role: (sort) => ({ role: sort }),
  status: (sort) => ({ status: sort }),
  lastLoginAt: (sort) => ({ lastLoginAt: nullsLast(sort) }),
  createdAt: (sort) => ({ createdAt: sort }),
};

// GET /api/admin/users — searchable and sortable;
// soft-deleted users only with includeDeleted=true
export const getUsers = async (req: Request, res: Response) => {
  const {
    page,
    limit,
    role,
    status,
    search,
    sortBy,
    sortOrder,
    includeDeleted,
  } = listUsersQuerySchema.parse(req.query);
  const where: Prisma.UserWhereInput = {
    ...deletedFilter(includeDeleted),
    ...(role && { role }),
    ...(status && { status }),
    ...(search && { OR: searchAny(["name", "username", "email"], search) }),
  };

  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [USER_ORDER[sortBy](sortOrder), { id: "asc" }],
    }),
    prisma.user.count({ where }),
  ]);

  return res.status(200).json({
    ...new ApiResponse(users),
    pagination: getPagination(total, page, limit),
  });
};

// GET /api/admin/users/:id
export const getUserById = async (req: Request, res: Response) => {
  const { id } = userIdParamsSchema.parse(req.params);

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new ApiError(404, "User not found");

  return res.status(200).json(new ApiResponse(user));
};

// POST /api/admin/users — super admin can create any role
export const createUser = async (req: Request, res: Response) => {
  const { password, ...fields } = createUserSchema.parse(req.body ?? {});

  await assertEmailAndUsernameFree(fields.email, fields.username);

  const user = await prisma.user.create({
    data: { ...fields, passwordHash: await hashPassword(password) },
  });

  return res.status(201).json(new ApiResponse(user, "User created successfully"));
};

// PATCH /api/admin/users/:id
export const updateUser = async (req: Request, res: Response) => {
  const { id } = userIdParamsSchema.parse(req.params);
  const { password, ...fields } = updateUserSchema.parse(req.body ?? {});

  await findUserOrThrow(id);

  // Stops a super admin from locking themselves out.
  if (id === req.user?.id && (fields.role !== undefined || fields.status !== undefined)) {
    throw new ApiError(400, "You cannot change your own role or status");
  }

  await assertEmailAndUsernameFree(fields.email, fields.username, id);

  // A new password ends every session and clears a lockout.
  const user = await prisma.user.update({
    where: { id },
    data: {
      ...fields,
      ...(password && {
        passwordHash: await hashPassword(password),
        tokensValidAfter: new Date(),
        failedLoginCount: 0,
        lockedUntil: null,
      }),
    },
  });

  if (password || (fields.status !== undefined && fields.status !== "ACTIVE")) {
    await revokeUserRefreshTokens(id);
  }

  return res.status(200).json(new ApiResponse(user, "User updated successfully"));
};

// DELETE /api/admin/users/:id — soft delete; frees email and username for reuse
export const deleteUser = async (req: Request, res: Response) => {
  const { id } = userIdParamsSchema.parse(req.params);

  if (id === req.user?.id) throw new ApiError(400, "You cannot delete yourself");

  const user = await findUserOrThrow(id);

  await prisma.user.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      email: freeUniqueValue(user.email, 255),
      username: freeUniqueValue(user.username, 30),
    },
  });
  await revokeUserRefreshTokens(id);

  return res.status(200).json(new ApiResponse(null, "User deleted successfully"));
};

// POST /api/admin/users/:id/unlock — clears a login lockout early.
export const unlockUser = async (req: Request, res: Response) => {
  const { id } = userIdParamsSchema.parse(req.params);

  await findUserOrThrow(id);

  const user = await prisma.user.update({
    where: { id },
    data: { failedLoginCount: 0, lockedUntil: null },
  });

  return res.status(200).json(new ApiResponse(user, "User unlocked successfully"));
};
