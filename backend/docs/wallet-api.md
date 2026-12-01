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

## Transfer fees and wallet administration

The entered amount is the amount the recipient receives. For example, for a
₹100 transfer with a ₹2 fee, the sender must have ₹102. The sender is debited
₹102, the recipient gets ₹100, and ₹2 is recorded as collected fees. Fees
can be disabled, fixed in paise, or set as a percentage stored in basis points
(250 means 2.50%). Percentage fees round half up to the nearest paisa.
Deposits carry no fee.

Authenticated clients can get a quote at
`GET /api/wallet/transfers/quote?amountPaise=10000`. Pass the quote's
`feePaise` string as `expectedFeePaise` when submitting a transfer to guard
against a fee change. A mismatch returns 409 with `details.code: FEE_CHANGED`.
Clients that omit this optional field get the fee in effect when the transfer runs.

Admins can use these endpoints under `/api/admin/wallet`:

- `GET /accounts` lists accounts, balances, and owner details. Search by
  account ID, username, name, or email using `search`.
- `GET /transactions` lists deposits and transfers and reports total fee
  revenue. Filter by `accountId` to see one wallet's activity.
- `GET /fee` reads the setting. `PATCH /fee` accepts a mode and an integer value,
  such as `{"mode":"FIXED","value":200}` for ₹2.

Lists accept `page` and `limit`. The transaction ledger starts when this
migration is applied. Earlier balances remain intact. Earlier movements lack
the source data required to reconstruct a complete transaction history.

Run the integration suite against a disposable database with a fresh
migration. Fee tests update the global fee setting while they run.
