// Chat load test: opens many guest connections to one stream and measures message latency.
//
// Usage:   node chat-load.js <url> [viewers=50] [streamId=1] [token]
// Example: node chat-load.js https://app.<your-ip>.sslip.io 100 12 eyJhbGci...
//
// Without a token, only connections are tested. With the login token of a user, that user
// also sends a timestamped message every 2 seconds so delivery latency can be measured.
import { io } from "socket.io-client";

const [url, n = "50", streamId = "1", token] = process.argv.slice(2);
const N = Number(n);
const SID = Number(streamId);
let connected = 0;
let failed = 0;
const delays = []; // send-to-receive latency of each message, in ms

// Guest connections that join the stream
for (let i = 0; i < N; i++) {
  const s = io(url, { transports: ["websocket"], forceNew: true });
  s.on("connect", () => {
    connected++;
    s.emit("room:join", { streamId: SID });
  });
  s.on("connect_error", () => failed++);
  s.on("chat:message", (m) => {
    const sentAt = Number(m.text.split("|")[1]); // message format: "loadtest|<send time>"
    if (sentAt) delays.push(Date.now() - sentAt);
  });
}

// Signed-in sender
if (token) {
  const sender = io(url, { transports: ["websocket"], auth: { token }, forceNew: true });
  sender.on("connect", () => {
    sender.emit("room:join", { streamId: SID });
    setInterval(() => {
      sender.emit("chat:send", { streamId: SID, text: `loadtest|${Date.now()}` });
    }, 2000);
  });
  sender.on("error", (e) => console.log("Send failed:", e.message));
}

// Print statistics every 5 seconds
setInterval(() => {
  const avg = delays.length ? Math.round(delays.reduce((a, b) => a + b, 0) / delays.length) : "-";
  const max = delays.length ? Math.max(...delays) : "-";
  console.log(
    `connected ${connected}/${N}, failed ${failed}, received ${delays.length} in 5 s, avg ${avg} ms, max ${max} ms`,
  );
  delays.length = 0;
}, 5000);
