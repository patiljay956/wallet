import { randomBytes } from "node:crypto";

// Soft-deleted rows keep their unique values (slug, SKU, name), which would block
// creating a new record with the same value. On delete we append a suffix to free
// it: "cat-care" becomes "cat-care--deleted-1a2b3c4d". maxLength = the column size.
export const freeUniqueValue = (value: string, maxLength: number) => {
  const suffix = `--deleted-${randomBytes(4).toString("hex")}`;
  return value.slice(0, maxLength - suffix.length) + suffix;
};
