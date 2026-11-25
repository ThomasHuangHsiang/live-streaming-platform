import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

export default function PerksEditor() {
  const { user } = useAuth();
  const [perks, setPerks] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api(`/subscriptions/${user.id}`)
      .then((d) => setPerks(d.perks))
      .catch(() => {});
  }, [user.id]);

  async function save() {
    await api("/subscriptions/perks", { method: "PATCH", body: { perks } });
    setSaved(true);
  }

  return (
    <>
      <div className="panel-header">
        <h3 className="panel-title">🎁 訂閱者福利</h3>
      </div>
      <textarea
        className="edit-form-textarea"
        rows={3}
        maxLength={200}
        value={perks}
        placeholder="例如：訂閱者可以點歌、優先回答問題"
        onChange={(e) => {
          setPerks(e.target.value);
          setSaved(false);
        }}
      />
      <div className="form-actions perks-actions">
        <button className="btn-submit" onClick={save}>
          儲存
        </button>
        {saved && <span className="perks-saved">✓ 已儲存</span>}
        <span className="perks-hint">{perks.length} / 200</span>
      </div>
    </>
  );
}
