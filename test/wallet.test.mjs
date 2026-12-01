import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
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

const request = async (path, { body, key, expectedStatus = 200 } = {}) => {
    const response = await fetch(baseUrl + path, {
        method: body === undefined ? "GET" : "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            ...(key ? { "Idempotency-Key": key } : {}),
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

test("concurrent transfers preserve the total and refuse excess debits", async () => {
    const accounts = await createWalletPair(1_000);
    const body = { ...accounts, amountPaise: 175 };
    const attempts = await Promise.all(Array.from({ length: 8 }, async () => {
        const response = await fetch(baseUrl + "/transfers", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });
        await response.json();
        return response.status;
    }));

    assert.deepEqual(attempts.sort(), [200, 200, 200, 200, 200, 409, 409, 409]);
    const source = BigInt(await balance(accounts.fromAccountId));
    const destination = BigInt(await balance(accounts.toAccountId));
    assert.equal(source, 125n);
    assert.equal(destination, 875n);
    assert.equal(source + destination, 1_000n);
});

test("replays simultaneous transfers with the same key once", async () => {
    const accounts = await createWalletPair(500);
    const body = { ...accounts, amountPaise: 175 };
    const key = randomUUID();

    const results = await Promise.all([
        request("/transfers", { body, key }),
        request("/transfers", { body, key }),
    ]);
    assert.deepEqual(results[0], results[1]);
    await request("/transfers", {
        body: { ...body, amountPaise: 100 },
        key,
        expectedStatus: 409,
    });
    assert.equal(await balance(accounts.fromAccountId), "325");
    assert.equal(await balance(accounts.toAccountId), "175");
});

test("replays account creation and deposits with the same key", async () => {
    await createWalletPair(500);
    const create = () => request("/accounts", {
        body: {}, key: "create-account", expectedStatus: 201,
    });
    const account = await create();
    assert.deepEqual(await create(), account);

    const path = `/accounts/${account.data.id}/deposits`;
    const deposit = () => request(path, { body: { amountPaise: 100 }, key: "top-up" });
    assert.deepEqual(await deposit(), await deposit());
    assert.equal(await balance(account.data.id), "100");
});

test("a fresh API process reads the committed balance and replays the same key", async () => {
    const accounts = await createWalletPair(500);
    const body = { ...accounts, amountPaise: 175 };
    const key = "restart-transfer";
    const original = await request("/transfers", { body, key });

    const { stdout } = await promisify(execFile)(process.execPath, [
        "test/wallet-restart.mjs",
    ], {
        env: {
            ...process.env,
            LOG_TO_CONSOLE: "false",
            WALLET_TEST_TOKEN: token,
            WALLET_TEST_BODY: JSON.stringify(body),
            WALLET_TEST_KEY: key,
        },
    });

    assert.deepEqual(JSON.parse(stdout), { balancePaise: "325", replay: original });
});

test("lists only the signed-in user's wallet accounts", async () => {
    await createWalletPair(100);
    const owned = await createWalletPair(250);

    const { data } = await request("/accounts");

    assert.deepEqual(data.map(({ id }) => id).sort(), [
        owned.fromAccountId,
        owned.toAccountId,
    ].sort());
    assert.equal(data.find(({ id }) => id === owned.fromAccountId).balancePaise, "250");
});
