# Wallet frontend

Next.js App Router, shadcn/ui preset `b3ty6ZDu2U`, and TanStack Query.

1. Start PostgreSQL and the API from the sibling `backend` directory.
2. In this directory, run `npm ci` and `npm run dev`.
3. Open `http://localhost:3000`. Sign in or create a profile, then create a wallet account.

Next.js forwards `/api/*` to `http://127.0.0.1:5000` by default. Set
`BACKEND_URL` in `.env.local` if your API runs elsewhere. For HTTPS deployment,
add the frontend origin to the backend's `CORS_ORIGIN` and keep secure refresh
cookies enabled.

Deposit and transfer forms accept rupees. The API stores integer paise.
Deposits are simulated. To transfer funds, paste the recipient's account ID.

Run `npm run build`, `npm run typecheck`, and `npm run lint` to verify changes.
