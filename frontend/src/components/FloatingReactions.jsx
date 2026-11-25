import { useEffect, useState } from "react";
import { socket } from "../socket";

export default function FloatingReactions({ streamId }) {
  const [reactions, setReactions] = useState([]);

  useEffect(() => {
    const timers = new Set();

    const onReaction = (data) => {
      if (Number(data.streamId) !== Number(streamId)) return;

      const item = {
        id: data.id || `${Date.now()}-${Math.random()}`,
        emoji: data.emoji,
        offset: Math.floor(Math.random() * 56), // 0~55px 隨機水平偏移，避免連擊重疊
      };

      setReactions((prev) => [...prev.slice(-39), item]);

      const timer = setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== item.id));
        timers.delete(timer);
      }, 2200);

      timers.add(timer);
    };

    socket.on("reaction:new", onReaction);

    return () => {
      socket.off("reaction:new", onReaction);
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, [streamId]);

  return (
    <div className="floating-reactions-layer" aria-hidden="true">
      {reactions.map((r) => (
        <span
          key={r.id}
          className="floating-reaction-item"
          style={{ right: `${r.offset}px` }}
        >
          {r.emoji}
        </span>
      ))}
    </div>
  );
}