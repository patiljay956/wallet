import type { Request, Response } from "express";
import { prisma } from "../config/prisma.js";
import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../utils/api-response.js";
import { calculateFee, feeSettingId } from "../utils/wallet-fees.js";
import { runWalletMutation } from "../utils/wallet-mutation.js";
import {
    accountParamsSchema,
    depositSchema,
    feeQuoteSchema,
    idempotencyKeySchema,
    transferSchema,
} from "../validators/wallet.validator.js";

type WalletAccount = { id: string; userId: string; balancePaise: bigint };

const MAX_BALANCE_PAISE = 9_223_372_036_854_775_807n;

const accountResponse = ({ id, balancePaise }: WalletAccount) => ({
    id,
    balancePaise: balancePaise.toString(),
});

const assertCanCredit = (account: WalletAccount, amount: bigint) => {
    if (account.balancePaise + amount > MAX_BALANCE_PAISE) {
        throw new ApiError(409, "Account balance limit exceeded");
    }
};

export const createAccount = async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const key = idempotencyKeySchema.parse(req.get("Idempotency-Key"));
    const data = await runWalletMutation(userId, key, ["create-account"], async (tx) => {
        const account = await tx.walletAccount.create({ data: { userId } });
        return accountResponse(account);
    });

    res.status(201).json(new ApiResponse(data, "Account created"));
};

export const listAccounts = async (req: Request, res: Response) => {
    const accounts = await prisma.walletAccount.findMany({
        where: { userId: req.user!.id },
        orderBy: { id: "asc" },
    });

    res.json(new ApiResponse(accounts.map(accountResponse)));
};

export const getBalance = async (req: Request, res: Response) => {
    const { accountId } = accountParamsSchema.parse(req.params);
    const account = await prisma.walletAccount.findUnique({
        where: { id: accountId, userId: req.user!.id },
    });
    if (!account) throw new ApiError(404, "Account not found");

    res.json(new ApiResponse(accountResponse(account)));
};

export const deposit = async (req: Request, res: Response) => {
    const { accountId } = accountParamsSchema.parse(req.params);
    const { amountPaise } = depositSchema.parse(req.body);
    const amount = BigInt(amountPaise);
    const userId = req.user!.id;

    const key = idempotencyKeySchema.parse(req.get("Idempotency-Key"));

    const data = await runWalletMutation(userId, key, ["deposit", accountId, amountPaise], async (tx) => {
        const [current] = await tx.$queryRaw<WalletAccount[]>`
            SELECT id, user_id AS "userId", balance_paise AS "balancePaise"
            FROM wallet_accounts
            WHERE id = ${accountId}::uuid AND user_id = ${userId}::uuid
            FOR UPDATE
        `;
        if (!current) throw new ApiError(404, "Account not found");
        assertCanCredit(current, amount);

        const account = await tx.walletAccount.update({
            where: { id: accountId },
            data: { balancePaise: { increment: amount } },
        });
        await tx.walletTransaction.create({
            data: { kind: "DEPOSIT", actorId: userId, toAccountId: accountId, amountPaise: amount, feePaise: 0n },
        });
        return accountResponse(account);
    });

    res.json(new ApiResponse(data, "Deposit completed"));
};

export const getTransferQuote = async (req: Request, res: Response) => {
    const { amountPaise } = feeQuoteSchema.parse(req.query);
    const setting = await prisma.walletFeeSetting.findUniqueOrThrow({ where: { id: feeSettingId } });
    const fee = calculateFee(BigInt(amountPaise), setting);

    res.json(new ApiResponse({
        amountPaise: String(amountPaise),
        feePaise: fee.toString(),
        totalPaise: (BigInt(amountPaise) + fee).toString(),
    }));
};

export const transfer = async (req: Request, res: Response) => {
    const { fromAccountId, toAccountId, amountPaise, expectedFeePaise } = transferSchema.parse(req.body);
    const amount = BigInt(amountPaise);
    const userId = req.user!.id;

    const key = idempotencyKeySchema.parse(req.get("Idempotency-Key"));

    const balances = await runWalletMutation(
        userId,
        key,
        expectedFeePaise === undefined
            ? ["transfer", fromAccountId, toAccountId, amountPaise]
            : ["transfer", fromAccountId, toAccountId, amountPaise, expectedFeePaise],
        async (tx) => {
            // Acquire locks in the same order, including for transfers in opposite directions.
            const accounts = await tx.$queryRaw<WalletAccount[]>`
                SELECT id, user_id AS "userId", balance_paise AS "balancePaise"
                FROM wallet_accounts
                WHERE id IN (${fromAccountId}::uuid, ${toAccountId}::uuid)
                ORDER BY id
                FOR UPDATE
            `;
            const source = accounts.find(({ id }) => id === fromAccountId);
            const destination = accounts.find(({ id }) => id === toAccountId);
            if (!source || source.userId !== userId || !destination) {
                throw new ApiError(404, "Account not found");
            }
            const setting = await tx.walletFeeSetting.findUniqueOrThrow({ where: { id: feeSettingId } });
            const fee = calculateFee(amount, setting);
            if (expectedFeePaise !== undefined && BigInt(expectedFeePaise) !== fee) {
                throw new ApiError(409, "Transfer fee changed. Review the updated fee and try again.", { code: "FEE_CHANGED" });
            }
            const total = amount + fee;
            if (source.balancePaise < total) throw new ApiError(409, "Insufficient funds");
            assertCanCredit(destination, amount);

            const from = await tx.walletAccount.update({
                where: { id: fromAccountId },
                data: { balancePaise: { decrement: total } },
            });
            await tx.walletAccount.update({
                where: { id: toAccountId },
                data: { balancePaise: { increment: amount } },
            });

            const transaction = await tx.walletTransaction.create({
                data: {
                    kind: "TRANSFER",
                    actorId: userId,
                    fromAccountId,
                    toAccountId,
                    amountPaise: amount,
                    feePaise: fee,
                },
            });

            return {
                from: accountResponse(from),
                toAccountId,
                transactionId: transaction.id,
                amountPaise: amount.toString(),
                feePaise: fee.toString(),
                totalPaise: total.toString(),
            };
        },
    );

    res.json(new ApiResponse(balances, "Transfer completed"));
};
