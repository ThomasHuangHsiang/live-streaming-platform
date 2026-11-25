import { useEffect, useState } from "react";
import { socket } from "../socket";

export default function DonationOverlay({ streamId }) {
  const [queue, setQueue] = useState([]);
  const current = queue[0];

  useEffect(() => {
    const onDonation = (d) => d.streamId === streamId && setQueue((q) => [...q, d]);
    // New subscriptions share the same animation queue.
    const onSub = (d) =>
      d.streamId === streamId &&
      setQueue((q) => [...q, { id: `sub-${Date.now()}`, from: d.from, amount: 0, isSub: true }]);
    socket.on("donation:new", onDonation);
    socket.on("subscription:new", onSub);
    return () => {
      socket.off("donation:new", onDonation);
      socket.off("subscription:new", onSub);
    };
  }, [streamId]);

  // Show each item for 4 seconds, then the next one.
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), 4000);
    return () => clearTimeout(timer);
  }, [current?.id]);

  if (!current) return null;
  if (current.isSub) {
    return (
      <div key={current.id} className="donation-pop sub">
        ⭐ <strong>{current.from.displayName}</strong> 訂閱了！
      </div>
    );
  }
  const level = current.amount >= 500 ? "big" : current.amount >= 100 ? "mid" : "small";
  return (
    <div key={current.id} className={`donation-pop ${level}`}>
      <strong>{current.from.displayName}</strong> 打賞了 {current.amount} 幣
      {current.message && <p>{current.message}</p>}
    </div>
  );
}
