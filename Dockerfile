# syntax=docker/dockerfile:1
# Built on the server itself (Oracle Ampere = arm64, same as Apple Silicon).

FROM node:22-alpine AS base
# openssl: required by Prisma's query engine on Alpine.
RUN apk add --no-cache openssl

FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# One-off jobs: apply database migrations and create the first accounts.
#   docker compose run --rm tools npx prisma migrate deploy
#   docker compose run --rm -e SEED_OWNER_PASSWORD=... -e SEED_ADMIN_PASSWORD=... tools npx prisma db seed
FROM base AS tools
WORKDIR /app
# Prisma is pinned on purpose; don't show its "update available" banner.
ENV PRISMA_HIDE_UPDATE_MESSAGE=1
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npx prisma generate
CMD ["npx", "prisma", "migrate", "deploy"]

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
