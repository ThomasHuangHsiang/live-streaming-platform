import "dotenv/config";          // 一定放第一行，先讀 .env
import http from "node:http";
import { app } from "./app.js";

const server = http.createServer(app);
const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`後端啟動：http://localhost:${port}`));