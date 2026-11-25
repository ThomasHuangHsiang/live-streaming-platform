import { useState } from "react";
import { api } from "../api";

export default function AdBreakPanel({ streamId }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setMsg("");
    setError("");
    try {
      const r = await api("/ads/break", { method: "POST", body: { streamId } });
      setMsg(
        r.sent === 0
          ? "目前沒有需要看廣告的觀眾（訂閱者免廣告）"
          : `已對 ${r.sent} 位觀眾播放廣告，每位看完你會得到 1 幣`,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="costream-panel">
      <h3 className="costream-panel-title">📺 插播廣告</h3>
      <p className="muted-text">訂閱者不會看到廣告，兩次插播至少隔 5 分鐘。</p>
      <div className="form-actions">
        <button className="btn-subscribe" disabled={busy} onClick={run}>
          {busy ? "播放中…" : "播放廣告"}
        </button>
      </div>
      {msg && <p className="invite-feedback">{msg}</p>}
      {error && <p className="error-message">{error}</p>}
    </div>
  );
}
