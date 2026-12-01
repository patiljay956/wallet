# Backend setup

Use Node.js 24 and Docker Compose. From the backend directory, copy
`.env.example` to `.env`. Set `JWT_SECRET` to the output of
`openssl rand -hex 32`. Set the three `SUPER_ADMIN_*` credentials if
you need a local super admin. Keep PostgreSQL credentials and port in
`DATABASE_URL` in sync with the Compose settings.

```sh
docker compose up -d --wait postgres
npm ci
npm run db:deploy
npm run db:seed
npm run dev
```

`GET /api/health` checks the API process. `GET /api/health/ready`
checks its PostgreSQL connection and returns 503 when unavailable.
Use `db:migrate` when creating migrations and `db:deploy` when applying
existing migrations to a new environment. The seed skips creation when a
super admin already exists.

Register or log in at `/api/auth/register` or `/api/auth/login`.
Use the response token as `Authorization: Bearer <token>` for
`/api/auth/me` and protected routes. Include credentials when calling
auth from an allowed browser origin so the browser accepts the HTTP-only
refresh cookie. Refresh replaces the cookie. Logout-all revokes all refresh
sessions and invalidates access tokens issued before the cutoff.

For production, use HTTPS, a unique JWT secret, explicit browser origins,
and a Secure refresh cookie. Set `TRUST_PROXY` to the actual hop count only
when every route to the backend passes through those trusted proxies and the
edge overwrites forwarded headers. With direct access, leave it at 0.
Keep the database and log volume private. Rate limit counters are per
process, so plan for a shared store when scaling to multiple backend instances.

Winston writes rotating JSON logs to `LOGS_DIR` (default `./logs`).
The `app`, `api`, `error`, and `security` streams share request IDs
where applicable. Auth request bodies are omitted. Sensitive query fields
are redacted. Retention defaults to 90 days.

See the [wallet API](wallet-api.md) for endpoints and integration tests.
