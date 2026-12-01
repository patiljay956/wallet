# Wallet API

Apply the migrations with `npm run db:deploy`. Start the API with
`npm run dev`. Log in with `POST /api/auth/login`, then send the access
token as `Authorization: Bearer <token>` on every wallet request.

| Method | Path | JSON body |
| --- | --- | --- |
| POST | `/api/wallet/accounts` | `{}` |
| GET | `/api/wallet/accounts` | None |
| GET | `/api/wallet/accounts/:accountId` | None |
| POST | `/api/wallet/accounts/:accountId/deposits` | `{"amountPaise":500}` |
| POST | `/api/wallet/transfers` | `{"fromAccountId":"<uuid>","toAccountId":"<uuid>","amountPaise":175}` |

Send amounts as positive, safe JSON integers in paise. Balance responses use
decimal strings such as `"325"` so large balances remain exact.

Users can create multiple accounts and can read, deposit into, and send
from their own accounts. A transfer can credit another user's account
without exposing its balance. Deposits simulate funding within the assignment.
A transfer with insufficient funds returns HTTP 409.

Include `Idempotency-Key` on wallet POST requests you may retry. Use a new key
for each intended operation and reuse it with the same request on retries.
Keys are scoped to the signed-in user. A successful replay returns the
original response. Reusing a key for a different operation or amount returns
HTTP 409. A refused request leaves the key available for another attempt.

Run `npm test` against a development PostgreSQL database with the migrations
applied. The tests start an API on a temporary port, create isolated fixtures,
and clean them up. Docker Compose stores PostgreSQL data in a named volume.
