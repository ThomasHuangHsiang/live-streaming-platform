import { useEffect, useState } from "react";
import { api } from "../api";

const ELIGIBILITY = {
  VIEWERS: "直播間所有觀眾",
  SUBSCRIBERS: "只限訂閱者",
  KEYWORD: "在聊天室打關鍵字的觀眾",
};
const EMPTY = { prize: "", eligibility: "VIEWERS", keyword: "", subMultiplier: 1 };

export default function RafflePanel({ streamId }) {
  const [raffle, setRaffle] = useState(null); // open or just-drawn raffle
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Restore the open raffle after a page reload.
  useEffect(() => {
    api(`/raffles/active?streamId=${streamId}`)
      .then(setRaffle)
      .catch(() => {});
  }, [streamId]);

  // Shared by start, draw and cancel: send the request and show the returned raffle.
  async function run(request) {
    setBusy(true);
    setError("");
    try {
      setRaffle(await request());
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function start(e) {
    e.preventDefault();
    run(() =>
      api("/raffles", {
        method: "POST",
        body: {
          streamId,
          prize: form.prize,
          eligibility: form.eligibility,
          keyword: form.eligibility === "KEYWORD" ? form.keyword : undefined,
          subMultiplier: Number(form.subMultiplier),
        },
      }),
    );
  }
  const draw = () => run(() => api(`/raffles/${raffle.id}/draw`, { method: "POST" }));
  const cancel = () =>
    run(() => api(`/raffles/${raffle.id}/cancel`, { method: "POST" }).then(() => null));
  const reset = () => {
    setRaffle(null);
    setForm(EMPTY);
  };

  return (
    <div className="costream-panel raffle-panel">
      <h3 className="costream-panel-title">🎁 抽獎</h3>

      {raffle?.status === "OPEN" && (
        <>
          <p className="raffle-line">
            獎品：<b>{raffle.prize}</b>
          </p>
          <p className="raffle-line">
            資格：{ELIGIBILITY[raffle.eligibility]}
            {raffle.keyword && `（「${raffle.keyword}」）`}
          </p>
          {raffle.subMultiplier > 1 && (
            <p className="raffle-line">訂閱者中獎機率 × {raffle.subMultiplier}</p>
          )}
          <div className="form-actions">
            <button className="btn-subscribe" disabled={busy} onClick={draw}>
              {busy ? "抽獎中…" : "🎲 開獎"}
            </button>
            <button className="btn-cancel" disabled={busy} onClick={cancel}>
              取消抽獎
            </button>
          </div>
        </>
      )}

      {raffle?.status === "DRAWN" && (
        <>
          <p className="raffle-winner">
            🎉 {raffle.winner.displayName} 抽中「{raffle.prize}」
          </p>
          <p className="muted-text">從 {raffle.candidateCount} 位符合資格的觀眾中抽出</p>
          <div className="form-actions">
            <button className="btn-subscribe" onClick={reset}>
              再辦一次
            </button>
          </div>
        </>
      )}

      {!raffle && (
        <form className="raffle-form" onSubmit={start}>
          <input
            className="chat-input-field"
            placeholder="獎品（例如：簽名照）"
            maxLength={100}
            required
            value={form.prize}
            onChange={(e) => setForm({ ...form, prize: e.target.value })}
          />
          <select
            className="dashboard-select"
            value={form.eligibility}
            onChange={(e) => setForm({ ...form, eligibility: e.target.value })}
          >
            {Object.entries(ELIGIBILITY).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {form.eligibility === "KEYWORD" && (
            <input
              className="chat-input-field"
              placeholder="關鍵字（例如：我要抽）"
              maxLength={30}
              required
              value={form.keyword}
              onChange={(e) => setForm({ ...form, keyword: e.target.value })}
            />
          )}
          {form.eligibility !== "SUBSCRIBERS" && (
            <label className="raffle-multiplier">
              訂閱者中獎機率 × {form.subMultiplier}
              <input
                type="range"
                min="1"
                max="10"
                value={form.subMultiplier}
                onChange={(e) => setForm({ ...form, subMultiplier: e.target.value })}
              />
            </label>
          )}
          <button className="btn-subscribe" disabled={busy}>
            {busy ? "建立中…" : "開始抽獎"}
          </button>
        </form>
      )}

      {error && <p className="error-message">{error}</p>}
    </div>
  );
}
