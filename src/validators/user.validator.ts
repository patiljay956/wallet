import { z } from "zod";
import { Role, UserStatus } from "../generated/prisma/enums.js";
import { adminListQuery, idParamsSchema, requiredText } from "./common.validator.js";

// Lowercase so "Jay@Mail.com" and "jay@mail.com" are the same account.
const emailField = z
  .string({ error: (issue) => (issue.input === undefined ? "Required" : "Must be a string") })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Must be a valid email" }).max(255, "Cannot exceed 255 characters"));

// No "@" allowed, so login can tell a username from an email.
const usernameField = z
  .string({ error: (issue) => (issue.input === undefined ? "Required" : "Must be a string") })
  .trim()
  .toLowerCase()
  .min(3, "Must be at least 3 characters")
  .max(30, "Cannot exceed 30 characters")
  .regex(/^[a-z0-9._]+$/, "Only letters, digits, dot and underscore");

// bcrypt only reads the first 72 bytes.
const passwordField = z
  .string({ error: (issue) => (issue.input === undefined ? "Required" : "Must be a string") })
  .min(8, "Must be at least 8 characters")
  .refine((password) => Buffer.byteLength(password, "utf8") <= 72, "Cannot exceed 72 bytes");

const userFields = {
  name: requiredText(100),
  username: usernameField,
  email: emailField,
  password: passwordField,
};

// ---------- Auth ----------

export const registerSchema = z.strictObject(userFields);

export const loginSchema = z.strictObject({
  // Username or email.
  identifier: requiredText(255).toLowerCase(),
  password: z.string({ error: "Required" }).min(1, "Cannot be empty"),
});

// ---------- Super admin user management ----------

export const createUserSchema = z.strictObject({
  ...userFields,
  role: z.enum(Role, { error: "Must be SUPER_ADMIN, ADMIN or USER" }).optional(),
  status: z.enum(UserStatus, { error: "Must be ACTIVE, INACTIVE or SUSPENDED" }).optional(),
});

export const updateUserSchema = createUserSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, "At least one field is required");

export const ADMIN_USER_SORT_FIELDS = [
  "name",
  "username",
  "email",
  "role",
  "status",
  "lastLoginAt",
  "createdAt",
] as const;

export type AdminUserSortField = (typeof ADMIN_USER_SORT_FIELDS)[number];

export const listUsersQuerySchema = z.object({
  ...adminListQuery(ADMIN_USER_SORT_FIELDS, {
    sortBy: "createdAt",
    sortOrder: "desc",
  }),
  role: z.enum(Role, { error: "Must be SUPER_ADMIN, ADMIN or USER" }).optional(),
  status: z.enum(UserStatus, { error: "Must be ACTIVE, INACTIVE or SUSPENDED" }).optional(),
});

export const userIdParamsSchema = idParamsSchema("user");
