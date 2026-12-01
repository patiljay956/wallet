import { z } from "zod";

const accountId = z.uuid().transform((id) => id.toLowerCase());
const amountPaise = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const accountParamsSchema = z.object({ accountId });

export const depositSchema = z.strictObject({ amountPaise });

export const transferSchema = z.strictObject({
    fromAccountId: accountId,
    toAccountId: accountId,
    amountPaise,
}).refine(({ fromAccountId, toAccountId }) => fromAccountId !== toAccountId, {
    path: ["toAccountId"],
    message: "Choose a different destination account",
});
