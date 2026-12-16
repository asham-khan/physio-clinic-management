#!/bin/sh
# Encrypted database backup.
#   1. pg_dump the database and check the dump is readable
#   2. encrypt it with age (public key only: the server can't decrypt its own backups)
#   3. keep the newest LOCAL_KEEP copies in /backups on the server
#   4. if an rclone remote is configured, copy off-site and prune old copies
#      (keep 30 daily + 12 monthly)
# Runs nightly in the `backup` container; run by hand with:
#   docker compose exec backup /scripts/backup.sh
set -eu
set -o pipefail

: "${POSTGRES_USER:?}" "${POSTGRES_PASSWORD:?}" "${POSTGRES_DB:?}"
: "${BACKUP_AGE_RECIPIENT:?Set BACKUP_AGE_RECIPIENT (age public key) in .env}"
PGHOST="${PGHOST:-postgres}"
LOCAL_DIR="${LOCAL_DIR:-/backups}"
LOCAL_KEEP="${LOCAL_KEEP:-14}"
REMOTE="${RCLONE_REMOTE:-}"           # e.g. oracle:clinic-backups ; empty = local only
PREFIX="${1:-clinic}"                  # file name prefix ("pre-restore" when called by restore.sh)

STAMP=$(date +%Y%m%d_%H%M%S)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
DUMP="$WORK/${PREFIX}_${STAMP}.dump"
ENC="${PREFIX}_${STAMP}.dump.age"

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }

# Keep the newest N files matching a pattern in a listing; print the rest (to delete).
older_than_newest() { sort | awk -v keep="$1" '{ a[NR] = $0 } END { for (i = 1; i <= NR - keep; i++) print a[i] }'; }

log "backup starting"
PGPASSWORD="$POSTGRES_PASSWORD" pg_dump --host="$PGHOST" --username="$POSTGRES_USER" \
  --dbname="$POSTGRES_DB" --format=custom --file="$DUMP"
# A dump that pg_restore can't list is useless: fail loudly instead of storing it.
TABLES=$(pg_restore --list "$DUMP" | grep -c " TABLE DATA " || true)
[ "$TABLES" -gt 0 ] || { log "ERROR: dump has no table data"; exit 1; }

mkdir -p "$LOCAL_DIR"
age -r "$BACKUP_AGE_RECIPIENT" -o "$LOCAL_DIR/$ENC" "$DUMP"
log "encrypted $ENC ($(du -h "$LOCAL_DIR/$ENC" | cut -f1), $TABLES tables)"

ls -1 "$LOCAL_DIR" | grep "^${PREFIX}_.*\.dump\.age$" | older_than_newest "$LOCAL_KEEP" | while read -r f; do
  rm -f "$LOCAL_DIR/$f"
done

if [ -n "$REMOTE" ] && [ "$PREFIX" != "clinic" ]; then
  # Safety copies (e.g. before a restore) go in their own folder, never pruned here.
  rclone copy "$LOCAL_DIR/$ENC" "$REMOTE/$PREFIX/"
  log "uploaded to $REMOTE/$PREFIX/"
elif [ -n "$REMOTE" ]; then
  rclone copy "$LOCAL_DIR/$ENC" "$REMOTE/daily/"
  rclone lsf "$REMOTE/daily/" | older_than_newest 30 | while read -r f; do
    rclone deletefile "$REMOTE/daily/$f"
  done
  if [ "$(date +%d)" = "01" ]; then
    rclone copyto "$LOCAL_DIR/$ENC" "$REMOTE/monthly/$ENC"
    rclone lsf "$REMOTE/monthly/" | older_than_newest 12 | while read -r f; do
      rclone deletefile "$REMOTE/monthly/$f"
    done
  fi
  log "uploaded to $REMOTE"
else
  log "WARNING: RCLONE_REMOTE not set; backup kept on this server only"
fi

[ "$PREFIX" = "clinic" ] && date '+%Y-%m-%d %H:%M:%S %Z' > "$LOCAL_DIR/last-success.txt"
log "backup complete: $ENC"
