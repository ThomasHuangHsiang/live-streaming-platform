import { useEffect, useState } from "react";
import { api } from "../api";
import { socket } from "../socket";
import { useAuth } from "../auth/AuthContext";

function calcRemaining(endsAt) {
  if (!endsAt) return 0;
  return Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 1000));
}

export default function PollCard({ streamId, isHost = false }) {
  const { user } = useAuth();
  const [poll, setPoll] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [voting, setVoting] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState("");

  // 1. 一開始取得進行中的投票（可能拿到 null）
  useEffect(() => {
    if (!streamId) return;
    let cancelled = false;

    api(`/streams/${streamId}/polls/active`)
      .then((data) => {
        if (!cancelled) {
          setPoll(data || null);
          if (data?.endsAt) setSecondsLeft(calcRemaining(data.endsAt));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [streamId, user?.id]);

  // 2. 監聽 poll:started、poll:updated、poll:ended
  useEffect(() => {
    if (!streamId) return;

    const onStarted = (newPoll) => {
      if (newPoll.streamId === streamId) {
        setPoll(newPoll);
        setSecondsLeft(calcRemaining(newPoll.endsAt));
        setError("");
      }
    };

    const onUpdated = ({ pollId, counts }) => {
      setPoll((prev) => (prev && prev.id === pollId ? { ...prev, counts } : prev));
    };

    const onEnded = (endedPoll) => {
      if (endedPoll.streamId === streamId) {
        setPoll((prev) =>
          prev && prev.id === endedPoll.id
            ? { ...endedPoll, myVote: prev.myVote }
            : endedPoll
        );
        setSecondsLeft(0);
      }
    };

    socket.on("poll:started", onStarted);
    socket.on("poll:updated", onUpdated);
    socket.on("poll:ended", onEnded);

    return () => {
      socket.off("poll:started", onStarted);
      socket.off("poll:updated", onUpdated);
      socket.off("poll:ended", onEnded);
    };
  }, [streamId]);

  // 3. 每秒計算一次 endsAt - 現在，顯示倒數秒數
  useEffect(() => {
    if (!poll || poll.status !== "OPEN") {
      setSecondsLeft(0);
      return;
    }

    setSecondsLeft(calcRemaining(poll.endsAt));
    const timer = setInterval(() => {
      setSecondsLeft(calcRemaining(poll.endsAt));
    }, 1000);

    return () => clearInterval(timer);
  }, [poll?.id, poll?.status, poll?.endsAt]);

  if (!poll) return null;

  const isEnded = poll.status !== "OPEN" || secondsLeft <= 0;
  const counts = poll.counts || [];
  const totalVotes = counts.reduce((sum, c) => sum + c, 0);
  const maxVotes = counts.length > 0 ? Math.max(...counts) : 0;

  // 觀眾點擊選項投票
  async function handleVote(optionIndex) {
    if (isEnded || poll.myVote !== null || voting) return;
    if (!user) {
      setError("請先登入後再投票");
      return;
    }

    setVoting(true);
    setError("");
    try {
      const updated = await api(`/polls/${poll.id}/vote`, {
        method: "POST",
        body: { optionIndex },
      });
      setPoll(updated);
    } catch (err) {
      setError(err.message || "投票失敗");
    } finally {
      setVoting(false);
    }
  }

  // 主播提早結束投票
  async function handleClosePoll() {
    if (closing) return;
    setClosing(true);
    setError("");
    try {
      const closed = await api(`/polls/${poll.id}/close`, { method: "POST" });
      setPoll((prev) => ({ ...closed, myVote: prev?.myVote ?? null }));
      setSecondsLeft(0);
    } catch (err) {
      setError(err.message || "結束投票失敗");
    } finally {
      setClosing(false);
    }
  }

  return (
    <div className="poll-card">
      <div className="poll-card-header">
        <span className="poll-badge">{isEnded ? "📊 投票已結束" : "📊 即時投票"}</span>
        <span className="poll-timer">
          {isEnded ? `共 ${totalVotes} 票` : `剩餘 ${secondsLeft} 秒`}
        </span>
      </div>

      <h4 className="poll-question">{poll.question}</h4>

      <div className="poll-options">
        {poll.options.map((opt, idx) => {
          const count = counts[idx] ?? 0;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const isWinner = isEnded && maxVotes > 0 && count === maxVotes;
          const isMyChoice = poll.myVote === idx;

          return (
            <button
              key={idx}
              type="button"
              className={`poll-option-btn ${isWinner ? "winner" : ""} ${isMyChoice ? "voted" : ""}`}
              disabled={poll.myVote !== null || isEnded || voting}
              onClick={() => handleVote(idx)}
            >
              <div className="poll-option-bar" style={{ width: `${pct}%` }} />
              <div className="poll-option-content">
                <span>
                  {opt} {isMyChoice && "✓"}
                </span>
                <span>
                  {count} 票 ({pct}%)
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {error && <p className="poll-error">{error}</p>}

      {isHost && !isEnded && (
        <button
          type="button"
          className="btn-close-poll"
          disabled={closing}
          onClick={handleClosePoll}
        >
          {closing ? "結束中..." : "⏹️ 提早結束"}
        </button>
      )}
    </div>
  );
}