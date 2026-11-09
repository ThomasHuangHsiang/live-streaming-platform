import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import { useAuth } from "../auth/AuthContext";

export default function ChatBox({ streamId }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [viewers, setViewers] = useState(0);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const listRef = useRef(null);

  useEffect(() => {
    const join = () => socket.emit("room:join", { streamId });
    const onHistory = (d) => d.streamId === streamId && setMessages(d.messages);
    const onMessage = (m) => m.streamId === streamId && setMessages((prev) => [...prev.slice(-199), m]);
    const onViewers = (d) => d.streamId === streamId && setViewers(d.count);
    const onError = (e) => setError(e.message);

    if (socket.connected) join();
    socket.on("connect", join);          // 斷線重連或登入後，自動重新加入
    socket.on("chat:history", onHistory);
    socket.on("chat:message", onMessage);
    socket.on("room:viewers", onViewers);
    socket.on("error", onError);

    return () => {
      socket.emit("room:leave", { streamId });
      socket.off("connect", join);
      socket.off("chat:history", onHistory);
      socket.off("chat:message", onMessage);
      socket.off("room:viewers", onViewers);
      socket.off("error", onError);
    };
  }, [streamId]);

  // 有新訊息就捲到最下面
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setError("");
    socket.emit("chat:send", { streamId, text });
    setText("");
  }

  return (
    <aside className="chat">
      <header>聊天室 · {viewers} 人在線上</header>
      <ul className="chat-list" ref={listRef}>
        {messages.map((m) => (
          <li key={m.id}>
            <b style={{ color: m.user.nameColor ?? undefined }}>{m.user.displayName}</b>：{m.text}
          </li>
        ))}
      </ul>
      {error && <p className="error">{error}</p>}
      {user ? (
        <form className="chat-input" onSubmit={send}>
          <input value={text} maxLength={200} placeholder="說點什麼…" onChange={(e) => setText(e.target.value)} />
          <button>送出</button>
        </form>
      ) : (
        <p className="muted">登入後才能聊天</p>
      )}
    </aside>
  );
}