# Physiotherapy Clinic — Clinic Management System

Internal clinic management system (patients, visits, clinical notes, billing, staff)
for a physiotherapy clinic. See `.claude/plans/` (or the project plan) for the
full architecture and build-phase plan.

## Local development

Requires Node 22+ and a local Postgres instance (the `docker-compose.yml` Postgres
service works for this, or use any local Postgres).

```bash
cp .env.example .env      # fill in DATABASE_URL etc.
npm install
npx prisma migrate dev    # applies prisma/migrations and generates the client
SEED_OWNER_PASSWORD=... SEED_ADMIN_PASSWORD=... npx prisma db seed
npm run dev
```

Open http://localhost:3000 — you'll be redirected to `/login`.

## Production deployment

Builds as a single Docker image (`Dockerfile`) and runs via `docker-compose.yml`
(app + Postgres + Caddy for automatic TLS + a nightly backup cron) on the Oracle
Cloud Always Free VM. See the project plan for DNS (DuckDNS), backup, and
monitoring setup.

```bash
cp .env.example .env      # fill in real production values, never commit this file
docker compose up -d --build
```
