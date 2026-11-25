#!/usr/bin/env bash
set -e
mkdir -p /opt/backups
cd /opt/live/infra
source .env
docker compose exec -T mysql mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" live \
  | gzip > /opt/backups/live-$(date +%F).sql.gz
find /opt/backups -name '*.sql.gz' -mtime +7 -delete   # 只留 7 天
# 6-2 廣告影片也一起備份
docker run --rm -v infra_ad_uploads:/data -v /opt/backups:/backup alpine \
  tar czf /backup/ads-$(date +%F).tar.gz -C /data .
find /opt/backups -name 'ads-*.tar.gz' -mtime +7 -delete
