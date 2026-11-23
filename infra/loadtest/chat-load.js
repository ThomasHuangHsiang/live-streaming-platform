// 用法：node chat-load.js <網址> <假觀眾數> <直播編號> [登入token]
// 例如：node chat-load.js https://app.20-205-19-46.sslip.io 100 12 eyJhbGci...
import { io } from "socket.io-client";

const [url, n = "50", streamId = "1", token] = process.argv.slice(2);
const N = Number(n);
const SID = Number(streamId);
let connected = 0;
let failed = 0;
const delays = [];   // 每則訊息從送出到收到花了幾毫秒

// 1. 開 N 個訪客連線，全部進到同一個直播間
for (let i = 0; i < N; i++) {
  const s = io(url, { transports: ["websocket"], forceNew: true });
  s.on("connect", () => {
    connected++;
    s.emit("room:join", { streamId: SID });
  });
  s.on("connect_error", () => failed++);
  s.on("chat:message", (m) => {
    const sentAt = Number(m.text.split("|")[1]);   // 訊息內容是 "loadtest|送出的時間"
    if (sentAt) delays.push(Date.now() - sentAt);
  });
}

// 2. 有給 token 的話，另外開一個登入的連線，每 2 秒發一則帶時間的訊息
if (token) {
  const sender = io(url, { transports: ["websocket"], auth: { token }, forceNew: true });
  sender.on("connect", () => {
    sender.emit("room:join", { streamId: SID });
    setInterval(() => {
      sender.emit("chat:send", { streamId: SID, text: `loadtest|${Date.now()}` });
    }, 2000);
  });
  sender.on("error", (e) => console.log("發訊息失敗：", e.message));
}

// 3. 每 5 秒印一次統計
setInterval(() => {
  const avg = delays.length ? Math.round(delays.reduce((a, b) => a + b, 0) / delays.length) : "-";
  const max = delays.length ? Math.max(...delays) : "-";
  console.log(`連線 ${connected}/${N}，失敗 ${failed}，5 秒內收到 ${delays.length} 則，平均延遲 ${avg} ms，最大 ${max} ms`);
  delays.length = 0;   // 清空，下一輪重新算
}, 5000);