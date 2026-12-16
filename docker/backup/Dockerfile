# Small image for nightly encrypted database backups (see scripts/backup.sh).
FROM alpine:3.20
# postgresql16-client must match the Postgres 16 server (pg_dump/pg_restore).
RUN apk add --no-cache postgresql16-client age rclone tzdata
COPY scripts/backup.sh scripts/restore.sh /scripts/
COPY docker/backup/entrypoint.sh /entrypoint.sh
RUN chmod +x /scripts/*.sh /entrypoint.sh
# Runs backup.sh every night at BACKUP_HOUR:00 local time (TZ).
CMD ["/entrypoint.sh"]
