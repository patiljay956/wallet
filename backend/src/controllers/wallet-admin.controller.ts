import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { ApiResponse } from "../utils/api-response.js";
import { getPagination } from "../utils/pagination.js";
import { feeSettingId } from "../utils/wallet-fees.js";
import { paginationQuery } from "../validators/common.validator.js";
import { feeSettingSchema } from "../validators/wallet.validator.js";

const accountQuery = z.object({ ...paginationQuery, search: z.string().trim().max(255).optional() });
const historyQuery = z.object({ ...paginationQuery, accountId: z.uuid().optional() });

export const listWalletAccounts = async (req: Request, res: Response) => {
    const { page, limit, search } = accountQuery.parse(req.query);
    const where = search ? {
        OR: [
            ...(z.uuid().safeParse(search).success ? [{ id: search }] : []),
            { user: { username: { contains: search, mode: "insensitive" as const } } },
            { user: { email: { contains: search, mode: "insensitive" as const } } },
            { user: { name: { contains: search, mode: "insensitive" as const } } },
        ],
    } : {};
    const [total, accounts] = await prisma.$transaction([
        prisma.walletAccount.count({ where }),
        prisma.walletAccount.findMany({
            where,
            orderBy: { id: "asc" },
            skip: (page - 1) * limit,
            take: limit,
            include: { user: { select: { id: true, name: true, username: true, email: true, status: true } } },
        }),
    ]);
    const items = accounts.map((account) => ({
        id: account.id, balancePaise: account.balancePaise.toString(), owner: account.user,
    }));
    res.json(new ApiResponse({ items, pagination: getPagination(total, page, limit) }));
};

export const listWalletTransactions = async (req: Request, res: Response) => {
    const { page, limit, accountId } = historyQuery.parse(req.query);
    const where = accountId ? { OR: [{ fromAccountId: accountId }, { toAccountId: accountId }] } : {};
    const [total, transactions, feeTotals] = await prisma.$transaction([
        prisma.walletTransaction.count({ where }),
        prisma.walletTransaction.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip: (page - 1) * limit,
            take: limit,
        }),
        prisma.$queryRaw<{ total: string }[]>`SELECT COALESCE(SUM(fee_paise), 0)::text AS total FROM wallet_transactions`,
    ]);
    const items = transactions.map(({ amountPaise, feePaise, ...transaction }) => ({
        ...transaction,
        amountPaise: amountPaise.toString(),
        feePaise: feePaise.toString(),
        totalPaise: (amountPaise + feePaise).toString(),
    }));
    res.json(new ApiResponse({
        items,
        pagination: getPagination(total, page, limit),
        totalFeesPaise: feeTotals[0]?.total ?? "0",
    }));
};

export const getWalletFeeSetting = async (_req: Request, res: Response) => {
    const { mode, value } = await prisma.walletFeeSetting.findUniqueOrThrow({ where: { id: feeSettingId } });
    res.json(new ApiResponse({ mode, value: value.toString() }));
};

export const updateWalletFeeSetting = async (req: Request, res: Response) => {
    const { mode, value } = feeSettingSchema.parse(req.body);
    const setting = await prisma.walletFeeSetting.update({
        where: { id: feeSettingId },
        data: { mode, value: BigInt(value) },
    });
    res.json(new ApiResponse({ mode: setting.mode, value: setting.value.toString() }, "Transfer fee updated"));
};
