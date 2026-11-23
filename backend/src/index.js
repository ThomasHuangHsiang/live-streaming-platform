import "dotenv/config";          // 一定放第一行，先讀 .env
import { initSocket } from "./socket/index.js";
import http from "node:http";
import { app } from "./app.js";
import { startCleanupJob }  from "./jobs/cleanup.js";
import { startPointsJob } from "./jobs/points.js";

const server = http.createServer(app);
initSocket(server);
startCleanupJob();
startPointsJob();
const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`後端啟動：http://localhost:${port}`));