import { z } from "zod";

export const requiredText = (max?: number) => {
  const schema = z
    .string({
      error: (issue) =>
        issue.input === undefined ? "Required" : "Must be a string",
    })
    .trim()
    .min(1, "Cannot be empty");

  return max === undefined
    ? schema
    : schema.max(max, `Cannot exceed ${max} characters`);
};

export const paginationQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
};

export type SortOrder = "asc" | "desc";

// Shorter search terms match too much to be useful, so they find nothing.
export const SEARCH_MIN_LENGTH = 3;

// ?search= on lists: case-insensitive "contains". Empty or shorter than
// SEARCH_MIN_LENGTH means no search, so the normal list is returned.
export const searchField = z
  .string({ error: "Must be a string" })
  .trim()
  .max(255, "Cannot exceed 255 characters")
  .optional()
  .transform((value) => (value && value.length >= SEARCH_MIN_LENGTH ? value : undefined));

// Admin lists only: search, sorting and a soft-delete switch on top of
// pagination. Public lists keep their fixed order, so the website is unaffected.
export const adminListQuery = <const T extends readonly [string, ...string[]]>(
  sortFields: T,
  defaults: { sortBy: T[number]; sortOrder: SortOrder }
) => ({
  ...paginationQuery,
  search: searchField,
  sortBy: z
    .enum(sortFields, { error: `Must be one of: ${sortFields.join(", ")}` })
    .default(defaults.sortBy),
  sortOrder: z
    .enum(["asc", "desc"], { error: "Must be asc or desc" })
    .default(defaults.sortOrder),
  includeDeleted: z
    .stringbool({ error: "Must be true or false" })
    .default(false),
});

export const idParamsSchema = (label: string) =>
  z.object({
    id: z.uuid({ error: `Invalid ${label} ID` }),
  });
