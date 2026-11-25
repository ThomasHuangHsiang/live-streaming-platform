import { useEffect, useState } from "react";
import { api } from "../api";
import { socket } from "../socket";
import { useAuth } from "../auth/AuthContext";

export default function RaffleCard({ streamId }) {
  const { user } = useAuth();
  const [raffle, setRaffle] = useState(null);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    // Fetch the open raffle for viewers who join late.
    api(`/raffles/active?streamId=${streamId}`)
      .then((r) => {
        setRaffle(r);
        setJoined(!!r?.joined);
      })
      .catch(() => {});

    const onStarted = (r) => {
      if (r.streamId === streamId) {
        setRaffle(r);
        setJoined(false);
      }
    };
    const onResult = (r) => {
      if (r.streamId === streamId) setRaffle(r);
    };
    const onCancelled = (r) => {
      if (r.streamId === streamId) setRaffle(null);
    };
    const onEntered = () => setJoined(true);

    socket.on("raffle:started", onStarted);
    socket.on("raffle:result", onResult);
    socket.on("raffle:cancelled", onCancelled);
    socket.on("raffle:entered", onEntered);
    return () => {
      socket.off("raffle:started", onStarted);
      socket.off("raffle:result", onResult);
      socket.off("raffle:cancelled", onCancelled);
      socket.off("raffle:entered", onEntered);
    };
  }, [streamId, user?.id]);

  if (!raffle) return null;

  if (raffle.status === "DRAWN") {
    const isMe = user?.id === raffle.winner?.id;
    return (
      <div className={`poll-card raffle-card${isMe ? " raffle-me" : ""}`}>
        <div className="poll-card-header">
          <span className="poll-badge">🎁 抽獎結果</span>
          <button className="raffle-close" onClick={() => setRaffle(null)}>
            ✕
          </button>
        </div>
        <p className="raffle-winner">
          🎉 恭喜 {raffle.winner.displayName} 抽中「{raffle.prize}」！
        </p>
        <p className="muted-text">從 {raffle.candidateCount} 位符合資格的觀眾中抽出</p>
        {isMe && <p className="raffle-line">你中獎了！請在聊天室跟主播聯絡領獎。</p>}
      </div>
    );
  }

  let howTo = "開獎時待在直播間就能參加";
  if (raffle.eligibility === "SUBSCRIBERS") howTo = "只限訂閱者，開獎時待在直播間就能參加";
  if (raffle.eligibility === "KEYWORD") howTo = `在聊天室輸入「${raffle.keyword}」就能參加`;

  return (
    <div className="poll-card raffle-card">
      <div className="poll-card-header">
        <span className="poll-badge">🎁 抽獎進行中</span>
        {raffle.subMultiplier > 1 && raffle.eligibility !== "SUBSCRIBERS" && (
          <span>訂閱者機率 × {raffle.subMultiplier}</span>
        )}
      </div>
      <p className="poll-question">獎品：{raffle.prize}</p>
      <p className="raffle-line">{user ? howTo : "登入後才能參加抽獎"}</p>
      {joined && <p className="raffle-joined">✓ 你已經參加了</p>}
    </div>
  );
}
