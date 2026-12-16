#!/bin/sh
# Restore the database from an encrypted backup.
#
#   docker compose stop app
#   docker compose run --rm -v /path/to/backup-key.txt:/key.txt:ro backup \
#       /scripts/restore.sh clinic_20261216_020000.dump.age
#   ./scripts/deploy.sh        # brings an older backup up to the current schema, restarts the app
#
# The file is looked up in /backups first, then in the rclone remote (daily/,
# then monthly/). The PRIVATE key is only mounted for the restore and is never
# kept on the server. A "pre-restore" backup of the current data is taken first.
set -eu
set -o pipefail

FILE="${1:?Usage: restore.sh <backup-file.dump.age>}"
KEY="${AGE_KEY_FILE:-/key.txt}"
: "${POSTGRES_USER:?}" "${POSTGRES_PASSWORD:?}" "${POSTGRES_DB:?}"
PGHOST="${PGHOST:-postgres}"
LOCAL_DIR="${LOCAL_DIR:-/backups}"
REMOTE="${RCLONE_REMOTE:-}"
[ -r "$KEY" ] || { echo "Private key not found at $KEY (mount it with -v ...:/key.txt:ro)"; exit 1; }

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

if [ -f "$LOCAL_DIR/$FILE" ]; then
  cp "$LOCAL_DIR/$FILE" "$WORK/in.age"
elif [ -n "$REMOTE" ] && rclone copyto "$REMOTE/daily/$FILE" "$WORK/in.age" 2>/dev/null; then :
elif [ -n "$REMOTE" ] && rclone copyto "$REMOTE/monthly/$FILE" "$WORK/in.age" 2>/dev/null; then :
else
  echo "Backup $FILE not found in $LOCAL_DIR${REMOTE:+ or $REMOTE}"; exit 1
fi

age -d -i "$KEY" -o "$WORK/in.dump" "$WORK/in.age"
pg_restore --list "$WORK/in.dump" > /dev/null   # refuse to touch the DB with a broken file

echo "Taking a safety backup of the current data first..."
/scripts/backup.sh pre-restore

echo "Restoring $FILE into $POSTGRES_DB ..."
PGPASSWORD="$POSTGRES_PASSWORD" pg_restore --host="$PGHOST" --username="$POSTGRES_USER" \
  --dbname="$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction "$WORK/in.dump"
echo "Restore complete. Now run ./scripts/deploy.sh to update the schema if needed and restart the app."
