#!/usr/bin/env bash
# Pull the latest code, build the frontend and restart changed services.
# Run on the server; GitHub Actions calls it after every push to main.
set -e
cd /opt/live
git pull
echo "== Building frontend =="
docker run --rm -v "$PWD/frontend":/app -w /app node:24 sh -c "npm ci && npm run build"
echo "== Updating services =="
cd infra
docker compose up -d --build
docker image prune -f
echo "== Deploy complete =="