import { initSocket } from "./socket/index.js";
import "dotenv/config";          // 一定放第一行，先讀 .env
import http from "node:http";
import { app } from "./app.js";
import { startCleanupJob } from "./services/cleanup.js";

const server = http.createServer(app);
initSocket(server);
startCleanupJob();
const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`後端啟動：http://localhost:${port}`));