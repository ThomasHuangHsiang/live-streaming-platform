# live-streaming-platform
## instructions to observe
cd /opt/live/infra
docker compose ps                       # 每個服務是不是活著 \n
docker compose logs -f --tail 100 backend   # 看後端即時紀錄，Ctrl+C 離開 \n
docker compose restart backend          # 重啟某個服務 \n
docker stats                            # 看 CPU、記憶體用量 \n
