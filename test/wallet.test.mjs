import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, afterEach, before, test } from "node:test";
import "dotenv/config";
import app from "../dist/src/app.js";
import { prisma } from "../dist/src/config/prisma.js";
import { signToken } from "../dist/src/utils/jwt.js";

let server;
let baseUrl;
let token;
const testUserIds = [];

before(async () => {
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}/api/wallet`;
});

afterEach(async () => {
    await prisma.user.deleteMany({ where: { id: { in: testUserIds } } });
    testUserIds.length = 0;
});

after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
});

const request = async (path, { body, expectedStatus = 200 } = {}) => {
    const response = await fetch(baseUrl + path, {
        method: body === undefined ? "GET" : "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, expectedStatus, JSON.stringify(result));
    return result;
};

const createWalletPair = async (initialBalance) => {
    const suffix = randomUUID().slice(0, 12);
    const user = await prisma.user.create({
        data: {
            name: "Wallet Test",
            username: `wallet_${suffix}`,
            email: `wallet_${suffix}@example.invalid`,
            passwordHash: "unused",
        },
    });
    testUserIds.push(user.id);
    token = signToken(user.id);

    const from = await request("/accounts", { body: {}, expectedStatus: 201 });
    const to = await request("/accounts", { body: {}, expectedStatus: 201 });
    await request(`/accounts/${from.data.id}/deposits`, {
        body: { amountPaise: initialBalance },
    });

    return { fromAccountId: from.data.id, toAccountId: to.data.id };
};

const balance = async (id) => (await request(`/accounts/${id}`)).data.balancePaise;

test("transfers paise from the source to the destination", async () => {
    const accounts = await createWalletPair(500);

    await request("/transfers", { body: { ...accounts, amountPaise: 175 } });

    assert.equal(await balance(accounts.fromAccountId), "325");
    assert.equal(await balance(accounts.toAccountId), "175");
});

test("refuses an overdraft and leaves both balances unchanged", async () => {
    const accounts = await createWalletPair(100);

    const result = await request("/transfers", {
        body: { ...accounts, amountPaise: 101 },
        expectedStatus: 409,
    });

    assert.equal(result.message, "Insufficient funds");
    assert.equal(await balance(accounts.fromAccountId), "100");
    assert.equal(await balance(accounts.toAccountId), "0");
});
