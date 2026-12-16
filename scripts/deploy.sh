#!/bin/sh
# Install or update the clinic app on the server. Safe to run any time.
#   ./scripts/deploy.sh
# Steps run one after another: build -> start database -> apply migrations ->
# start everything -> wait until the site answers.
set -eu
cd "$(dirname "$0")/.."
COMPOSE="docker compose ${COMPOSE_ARGS:-}"

[ -f .env ] || [ -n "${COMPOSE_ARGS:-}" ] || { echo "Missing .env — copy .env.example and fill it in (see docs/DEPLOY.md)."; exit 1; }

echo "==> Building images"
$COMPOSE --profile tools build

echo "==> Starting database"
$COMPOSE up -d --wait postgres

echo "==> Applying database migrations"
$COMPOSE --profile tools run --rm -T tools npx prisma migrate deploy < /dev/null

echo "==> Starting app, web server and backups"
$COMPOSE up -d --remove-orphans

echo "==> Waiting for the app to be healthy"
i=0
until [ "$($COMPOSE ps app --format '{{.Health}}' 2>/dev/null)" = "healthy" ]; do
  i=$((i + 1))
  [ "$i" -gt 40 ] && { echo "App did not become healthy. Check: docker compose logs app"; exit 1; }
  sleep 3
done
$COMPOSE ps --format 'table {{.Service}}\t{{.Status}}'
echo "==> Done."
