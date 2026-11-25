import "dotenv/config"; // load .env before any other module reads process.env
import http from "node:http";
import { app } from "./app.js";
import { initSocket } from "./socket/index.js";
import { startCleanupJob } from "./jobs/cleanup.js";
import { startPointsJob } from "./jobs/points.js";

const server = http.createServer(app);
initSocket(server);
startCleanupJob();
startPointsJob();

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Backend listening on http://localhost:${port}`));
