import assert from "node:assert/strict";
import { once } from "node:events";
import "dotenv/config";
import app from "../dist/src/app.js";
import { prisma } from "../dist/src/config/prisma.js";

const server = app.listen(0, "127.0.0.1");
await once(server, "listening");

try {
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/wallet`;
    const body = JSON.parse(process.env.WALLET_TEST_BODY);
    const headers = {
        Authorization: `Bearer ${process.env.WALLET_TEST_TOKEN}`,
        "Content-Type": "application/json",
        "Idempotency-Key": process.env.WALLET_TEST_KEY,
    };
    const replay = await fetch(baseUrl + "/transfers", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
    });
    assert.equal(replay.status, 200);
    const balance = await fetch(baseUrl + "/accounts/" + body.fromAccountId, { headers });
    assert.equal(balance.status, 200);

    console.log(JSON.stringify({
        balancePaise: (await balance.json()).data.balancePaise,
        replay: await replay.json(),
    }));
} finally {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
}
