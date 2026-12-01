# Wallet

A full-stack wallet service for creating accounts, adding simulated funds, and transferring money in Indian rupees. PostgreSQL stores balances, transaction history, and idempotency keys. All money calculations use integer paise.

## Live demo

- [Wallet app on Vercel](https://wallet-ten-khaki.vercel.app/)
- [Backend API on Render](https://wallet-99gs.onrender.com/)
- [Backend and database readiness](https://wallet-99gs.onrender.com/api/health/ready)

The backend runs on Render's free tier and sleeps after inactivity. Please allow about **40–50 seconds** for the first request while it wakes up.

### Admin demo

Sign in with `admin@example.com` and the password shared privately with reviewers. Open **Admin** in the header to view accounts, transaction history, and transfer fee settings.

## Features

- Register or sign in, create multiple wallet accounts, and check their balances. Switch between rupees and paise, or read the selected balance in words.
- Add simulated funds and transfer to another wallet account by ID. The API debits and credits balances within one database transaction and refuses any transfer that would overdraw the sender.
- Preview the recipient amount, processing fee, and total debit. Admins can disable the fee or set a fixed amount or percentage. A stale fee quote must be reviewed before retrying.
- Retry wallet writes with an idempotency key. Reusing a key with the same request returns its original successful response.
- Open the role-protected admin panel to search accounts, inspect ownership and balances, review deposits and transfers, view collected fees, and edit the fee rule.

A ₹100 transfer with a ₹2 processing fee requires ₹102 in the sender's account. The recipient receives ₹100, and the ledger records ₹2 as collected fees. Fees start disabled. Percentage fees round half up to the nearest paisa.

## Tech stack

| Directory | Stack |
| --- | --- |
| [`backend/`](backend/) | Node.js 24, TypeScript, Express, Prisma, PostgreSQL, Zod, Winston |
| [`frontend/`](frontend/) | Next.js App Router, React, Tailwind CSS, shadcn/ui preset `b3ty6ZDu2U`, TanStack Query |

## Run locally

You need Node.js 24, npm, and Docker with the Compose plugin.

### 1. Start PostgreSQL and the API

```sh
cd backend
cp .env.example .env
openssl rand -hex 32
```

Set `JWT_SECRET` in `backend/.env` to the generated value. To use the admin panel, also set `SUPER_ADMIN_USERNAME`, `SUPER_ADMIN_EMAIL`, and `SUPER_ADMIN_PASSWORD`. The example database settings match the default Docker Compose service. If you change the database port or credentials, update `DATABASE_URL` too.

```sh
docker compose up -d --wait postgres
npm ci
npm run db:deploy
npm run db:seed
npm run dev
```

The seed creates the first super admin when credentials are supplied. The API listens on port `5000` by default. Check PostgreSQL readiness with `GET /api/health/ready`.

### 2. Start the frontend

From the repository root in a second terminal, run

```sh
cd frontend
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Create a profile and two wallet accounts, then add funds to one and transfer to the other using its account ID. To configure fees, sign in with the seeded admin credentials and open **Admin → Fees**.

The frontend forwards `/api/*` to `http://127.0.0.1:5000`. Copy `frontend/.env.example` to `frontend/.env.local` and set `BACKEND_URL` if the backend uses a different URL.

## API overview

| Area | Endpoints |
| --- | --- |
| Health | `GET /api/health`, `GET /api/health/ready` |
| Auth | `POST /api/auth/register`, `/login`, `/refresh`, `/logout`, `/logout-all` and `GET /api/auth/me` |
| Wallet accounts | `GET` and `POST /api/wallet/accounts`, `GET /api/wallet/accounts/:accountId` |
| Money movement | `POST /api/wallet/accounts/:accountId/deposits`, `GET /api/wallet/transfers/quote`, `POST /api/wallet/transfers` |
| Admin | `GET /api/admin/wallet/accounts`, `GET /api/admin/wallet/transactions`, `GET` and `PATCH /api/admin/wallet/fee` |

Protected endpoints accept `Authorization: Bearer <token>`. Wallet write requests accept the optional `Idempotency-Key` header. Transfer clients can submit the quoted `feePaise` as `expectedFeePaise` so a fee change returns HTTP 409 instead of charging a different amount.

## Tests and checks

Run integration tests against a disposable PostgreSQL database. The fee tests update the global fee setting. With the example Docker configuration, run from `backend/`

```sh
docker compose exec -T postgres sh -c 'createdb -U "$POSTGRES_USER" wallet_test'
export DATABASE_URL='postgresql://postgres:postgres@localhost:5432/wallet_test?schema=public'
npm run db:deploy
npm test
unset DATABASE_URL
```

The nine tests cover successful and refused transfers, concurrent transfers, duplicate writes, persistence across API processes, account ownership, fee calculations, stale quotes, and admin authorization. From `frontend/`, run `npm run lint`, `npm run typecheck`, and `npm run build`.

## More documentation

- [Backend configuration, authentication, and logs](backend/docs/backend-setup.md)
- [Wallet API, fee rules, and idempotency](backend/docs/wallet-api.md)
- [Frontend configuration](frontend/README.md)
