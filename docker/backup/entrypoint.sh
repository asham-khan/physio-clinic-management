#!/bin/sh
# busybox crond starts jobs with an empty environment, so save the settings
# backup.sh needs and load them in the cron job.
set -eu
umask 077
: > /etc/backup.env
for v in POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB PGHOST BACKUP_AGE_RECIPIENT RCLONE_REMOTE LOCAL_KEEP TZ; do
  eval "val=\${$v:-}"
  [ -n "$val" ] && printf "export %s='%s'\n" "$v" "$(printf %s "$val" | sed "s/'/'\\\\''/g")" >> /etc/backup.env
done
H="${BACKUP_HOUR:-2}"
mkdir -p /backups
echo "0 $H * * * . /etc/backup.env && /scripts/backup.sh >> /backups/backup.log 2>&1" | crontab -
echo "Nightly backup scheduled at $H:00 ($(date +%Z)); remote: ${RCLONE_REMOTE:-none (local only)}"
exec crond -f -l 6
