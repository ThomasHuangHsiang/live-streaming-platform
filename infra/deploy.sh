#!/usr/bin/env bash
set -e
cd /opt/live
git pull
echo "== 編譯前端 =="
docker run --rm -v "$PWD/frontend":/app -w /app node:24 sh -c "npm ci && npm run build"
echo "== 更新服務 =="
cd infra
docker compose up -d --build
docker image prune -f
echo "== 部署完成 =="