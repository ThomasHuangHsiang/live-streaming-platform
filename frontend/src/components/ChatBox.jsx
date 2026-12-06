import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import { useAuth } from "../auth/AuthContext";

const BADGE_MAP = {
  ACTIVE: { label: "活躍", className: "badge-active" },
  SUPPORTER: { label: "贊助", className: "badge-supporter" },
  LOYAL: { label: "鐵粉", className: "badge-loyal" },
  SUBSCRIBER: { label: "訂閱", className: "badge-subscriber" },
};

const REACTION_EMOJIS = ["❤️", "👏", "🔥", "🎉"];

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
    const onMessage = (m) =>
      m.streamId === streamId && setMessages((prev) => [...prev.slice(-199), m]);
    const onViewers = (d) => d.streamId === streamId && setViewers(d.count);
    const onError = (e) => setError(e.message);

    if (socket.connected) join();
    socket.on("connect", join);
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

  // Keep the newest message in view.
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

  function sendReaction(emoji) {
    socket.emit("reaction:send", { streamId, emoji });
  }

  return (
    <aside className="chat-container">
      <div className="chat-header">
        <span>💬 即時聊天室</span>
        <div className="chat-viewers-badge">
          <span className="live-dot small"></span>
          <span>{viewers} 人在線上</span>
        </div>
      </div>

      <ul className="chat-message-list" ref={listRef}>
        {messages.map((m) => (
          <li key={m.id} className="chat-message-item">
            {m.user.badges?.map((badge) => {
              const info = BADGE_MAP[badge];
              if (!info) return null;
              return (
                <span key={badge} className={`chat-badge ${info.className}`}>
                  {info.label}
                </span>
              );
            })}
            <span className="chat-user-name" style={{ color: m.user.nameColor ?? undefined }}>
              {m.user.displayName}
            </span>
            <span className="chat-text">：{m.text}</span>
          </li>
        ))}
      </ul>

      {error && (
        <div className="chat-error">
          <p className="error-message">{error}</p>
        </div>
      )}

      <div className="chat-footer">
        <div className="reaction-bar">
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="btn-admin-secondary reaction-btn"
              onClick={() => sendReaction(emoji)}
              title={`發送 ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>

        {user ? (
          <form className="chat-input-form" onSubmit={send}>
            <input
              className="chat-input-field"
              value={text}
              maxLength={200}
              placeholder="說點什麼…"
              onChange={(e) => setText(e.target.value)}
            />
            <button className="chat-btn-send">送出</button>
          </form>
        ) : (
          <p className="chat-muted-notice">🔒 登入後才能參與聊天</p>
        )}
      </div>
    </aside>
  );
}
