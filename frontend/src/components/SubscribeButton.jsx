import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

const fmt = (iso) => new Date(iso).toLocaleDateString("zh-TW");

export default function SubscribeButton({ streamerId }) {
  const { user, setUser } = useAuth();
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = () => api(`/subscriptions/${streamerId}`).then(setInfo);

  // Reload when the signed-in user changes so `mine` is accurate.
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [streamerId, user?.id]);

  if (!info) return error ? <p className="error-message">{error}</p> : null;
  const isSelf = user?.id === streamerId;

  async function subscribe() {
    if (!confirm(`花 ${info.price} 虛擬幣訂閱 ${info.days} 天？`)) return;
    setBusy(true);
    setError("");
    try {
      const data = await api(`/subscriptions/${streamerId}`, { method: "POST" });
      setUser({ ...user, coins: data.coins });
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="subscribe-box">
      <span className="subscribe-count">👥 {info.subscriberCount} 位訂閱者</span>

      {isSelf ? null : !user ? (
        <Link to="/login" className="subscribe-login">
          登入後訂閱 →
        </Link>
      ) : (
        <>
          <button
            className={`btn-subscribe${info.mine ? " renew" : ""}`}
            disabled={busy}
            onClick={subscribe}
          >
            {busy
              ? "處理中…"
              : info.mine
                ? `續訂 ${info.price} 幣`
                : `⭐ 訂閱 ${info.price} 幣 / ${info.days} 天`}
          </button>
          {info.mine && (
            <span className="subscribe-status">已訂閱 · {fmt(info.mine.expiresAt)} 到期</span>
          )}
        </>
      )}

      {info.perks && <p className="subscribe-perks">🎁 訂閱福利：{info.perks}</p>}
      {error && <p className="error-message">{error}</p>}
    </div>
  );
}
