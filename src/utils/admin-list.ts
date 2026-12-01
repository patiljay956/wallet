import type { SortOrder } from "../validators/common.validator.js";

type ContainsFilter = { contains: string; mode: "insensitive" };

// Case-insensitive "contains" on each field; use as `OR` so any field can match.
export const searchAny = <F extends string>(
  fields: readonly F[],
  search: string | undefined
) =>
  search
    ? fields.map(
        (field) =>
          ({ [field]: { contains: search, mode: "insensitive" } }) as Partial<
            Record<F, ContainsFilter>
          >
      )
    : undefined;

// Soft-deleted rows are hidden unless the admin asks for them.
export const deletedFilter = (includeDeleted: boolean) =>
  includeDeleted ? {} : { deletedAt: null };

// Nullable columns sort their empty values last in both directions.
export const nullsLast = (sort: SortOrder) => ({ sort, nulls: "last" as const });
