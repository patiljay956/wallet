import { z } from "zod";

const accountId = z.uuid().transform((id) => id.toLowerCase());
const amountPaise = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const accountParamsSchema = z.object({ accountId });

export const depositSchema = z.strictObject({ amountPaise });

export const transferSchema = z.strictObject({
    fromAccountId: accountId,
    toAccountId: accountId,
    amountPaise,
    expectedFeePaise: z.string().regex(/^(0|[1-9][0-9]{0,18})$/).optional(),
}).refine(({ fromAccountId, toAccountId }) => fromAccountId !== toAccountId, {
    path: ["toAccountId"],
    message: "Choose a different destination account",
});

export const idempotencyKeySchema = z
    .string()
    .regex(/^[A-Za-z0-9._:-]{1,128}$/, "Invalid Idempotency-Key header")
    .optional();

export const feeQuoteSchema = z.object({
    amountPaise: z.string().regex(/^[1-9][0-9]{0,15}$/).transform(Number).pipe(amountPaise),
});

export const feeSettingSchema = z.discriminatedUnion("mode", [
    z.strictObject({ mode: z.literal("NONE"), value: z.literal(0) }),
    z.strictObject({ mode: z.literal("FIXED"), value: amountPaise }),
    z.strictObject({ mode: z.literal("PERCENTAGE"), value: z.number().int().min(1).max(10_000) }),
]);
