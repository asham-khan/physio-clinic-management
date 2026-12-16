# Physio Clinic Management

A self-hosted clinic management system for a physiotherapy practice — patient
records, appointments, clinical session notes, staff accounts, and payment
tracking, built to replace paper- and messaging-based record-keeping for a
small clinic (10–25 patients/day).

## Features

- **Patients** — registration, search, sequential patient numbers, full
  treatment history.
- **Appointments & visits** — scheduling, check-in/check-out, automatic
  per-patient visit numbering, a daily reception view with status tracking
  (scheduled, checked in, completed, no-show, cancelled).
- **Clinical notes** — append-only session records (pain score, assessment,
  treatment, exercises, progress, home plan). Corrections create a new
  revision rather than overwriting history.
- **Staff & roles** — individual logins for Owner, Admin, Receptionist,
  Physiotherapist, and Assistant, each with a distinct permission set
  enforced server-side.
- **Audit log** — every record mutation is attributed to the user who made it.

## Tech stack

- [Next.js](https://nextjs.org) (App Router) + TypeScript + Tailwind CSS
- [Prisma](https://www.prisma.io) ORM + PostgreSQL
- Session-based authentication (argon2 password hashing, httpOnly cookies)
- Docker Compose + [Caddy](https://caddyserver.com) for deployment, with
  automatic TLS

## Getting started

Requires Node 22+ and a PostgreSQL instance.

```bash
cp .env.example .env              # fill in CLINIC_NAME, DATABASE_URL, etc.
npm install
npx prisma migrate dev            # applies migrations and generates the client
# Creates the Owner + Admin logins. Names/usernames come from SEED_OWNER_NAME,
# SEED_OWNER_USERNAME, SEED_ADMIN_NAME, SEED_ADMIN_USERNAME in .env
SEED_OWNER_PASSWORD=... SEED_ADMIN_PASSWORD=... npx prisma db seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — you'll be redirected to
the login page.

## Deployment

The app builds as a single Docker image and runs via `docker-compose.yml`
(app + Postgres + Caddy + a nightly backup job):

```bash
cp .env.example .env              # production values — never commit this file
docker compose up -d --build
```

Caddy handles TLS certificate issuance automatically once `CLINIC_DOMAIN` in
`.env` points at a real hostname.

## Project structure

```
src/app/          Routes (App Router) — patients, visits, staff, auth
src/components/   Shared UI components
src/lib/          Auth, permissions, Prisma client, audit logging
prisma/           Schema, migrations, seed script
scripts/          Backup script for production deployments
```

## License

Private/unlicensed — all rights reserved.

## Deploying

See [docs/DEPLOY.md](docs/DEPLOY.md) for putting the app on an Oracle Cloud Always Free server with automatic HTTPS and nightly encrypted backups.
