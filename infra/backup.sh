#!/usr/bin/env bash
set -e
mkdir -p /opt/backups
cd /opt/live/infra
source .env
docker compose exec -T mysql mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" live \
  | gzip > /opt/backups/live-$(date +%F).sql.gz
find /opt/backups -name '*.sql.gz' -mtime +7 -delete   # 只留 7 天