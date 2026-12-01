# syntax=docker/dockerfile:1

# ---- Base: same Node major as local development ----
FROM node:24-bookworm-slim AS base
WORKDIR /app
# Prisma's migration engine needs OpenSSL, which the slim image does not include.
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# ---- Build: install all deps, generate Prisma client, compile TypeScript ----
FROM base AS build
# tsconfig.json must be present before `npm ci`: the postinstall
# `prisma generate` reads it to choose `.js` import extensions.
COPY package.json package-lock.json tsconfig.json prisma.config.ts env.ts ./
COPY prisma ./prisma
RUN npm ci
COPY src ./src
RUN npm run build

# ---- Runtime: production deps + compiled output only ----
FROM base AS runtime
ENV NODE_ENV=production
COPY package.json package-lock.json tsconfig.json prisma.config.ts env.ts ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist

RUN mkdir -p logs && chown node:node logs
ENV LOGS_DIR=/app/logs
VOLUME ["/app/logs"]
USER node

ENV PORT=5000 NPM_CONFIG_UPDATE_NOTIFIER=false
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:' + process.env.PORT + '/api/health/ready').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Apply pending migrations, then start the API.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/src/server.js"]
