import { createHash } from "node:crypto";
import { prisma } from "../config/prisma.js";
import type { Prisma } from "../generated/prisma/client.js";
import { ApiError } from "./api-error.js";

type WalletTransaction = Pick<
    Prisma.TransactionClient,
    "$queryRaw" | "walletAccount" | "walletMutation" | "walletFeeSetting" | "walletTransaction"
>;

export const runWalletMutation = (
    userId: string,
    key: string | undefined,
    request: readonly (string | number)[],
    mutate: (tx: WalletTransaction) => Promise<Prisma.InputJsonObject>,
) => prisma.$transaction(async (tx) => {
    if (!key) return mutate(tx);

    const fingerprint = createHash("sha256").update(JSON.stringify(request)).digest("hex");
    // A duplicate insert waits for the first transaction to commit or roll back.
    const claim = await tx.walletMutation.createMany({
        data: { userId, key, fingerprint },
        skipDuplicates: true,
    });
    const where = { userId_key: { userId, key } };

    if (claim.count === 0) {
        const existing = await tx.walletMutation.findUniqueOrThrow({ where });
        if (existing.fingerprint !== fingerprint) {
            throw new ApiError(409, "Idempotency key already used for a different request");
        }
        return existing.response;
    }

    const response = await mutate(tx);
    await tx.walletMutation.update({ where, data: { response } });
    return response;
}, { isolationLevel: "ReadCommitted" });
