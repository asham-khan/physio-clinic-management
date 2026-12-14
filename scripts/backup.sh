#!/bin/sh
# Nightly backup: pg_dump -> encrypt with age -> upload to Oracle Object Storage via rclone.
# Run inside the `backup` container on a cron schedule (see docker-compose.yml).
set -eu

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
OUT_DIR=/tmp/backups
DUMP_FILE="$OUT_DIR/clinic_${TIMESTAMP}.dump"
ENC_FILE="${DUMP_FILE}.age"
REMOTE=oracle-backups:clinic-backups

mkdir -p "$OUT_DIR"

PGPASSWORD="$POSTGRES_PASSWORD" pg_dump \
  --host=postgres --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" \
  --format=custom --file="$DUMP_FILE"

age -r "$BACKUP_AGE_RECIPIENT" -o "$ENC_FILE" "$DUMP_FILE"
rm -f "$DUMP_FILE"

rclone copy "$ENC_FILE" "$REMOTE/daily/"
rm -f "$ENC_FILE"

# Retention: keep last 30 daily, last 12 monthly (first-of-month) backups.
rclone lsf "$REMOTE/daily/" | sort | head -n -30 | while read -r f; do
  rclone deletefile "$REMOTE/daily/$f"
done

DAY_OF_MONTH=$(date +%d)
if [ "$DAY_OF_MONTH" = "01" ]; then
  LATEST=$(rclone lsf "$REMOTE/daily/" | sort | tail -n 1)
  if [ -n "$LATEST" ]; then
    rclone copyto "$REMOTE/daily/$LATEST" "$REMOTE/monthly/$LATEST"
  fi
  rclone lsf "$REMOTE/monthly/" | sort | head -n -12 | while read -r f; do
    rclone deletefile "$REMOTE/monthly/$f"
  done
fi

echo "Backup complete: $TIMESTAMP"
