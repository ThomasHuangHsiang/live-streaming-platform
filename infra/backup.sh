#!/usr/bin/env bash
# Back up the database and uploaded ad videos to /opt/backups, keeping 7 days.
# Run daily from cron.
set -e
mkdir -p /opt/backups
cd /opt/live/infra
source .env
docker compose exec -T mysql mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" live \
  | gzip > /opt/backups/live-$(date +%F).sql.gz
find /opt/backups -name '*.sql.gz' -mtime +7 -delete

docker run --rm -v infra_ad_uploads:/data -v /opt/backups:/backup alpine \
  tar czf /backup/ads-$(date +%F).tar.gz -C /data .
find /opt/backups -name 'ads-*.tar.gz' -mtime +7 -delete
