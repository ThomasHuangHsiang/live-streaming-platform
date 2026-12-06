import { useEffect, useRef, useState } from "react";
import { api, apiUpload } from "../api";

const MAX_SEC = 60;
const MAX_MB = 20;
const EMPTY = { sponsor: "", slogan: "" };

export default function AdminAds() {
  const [ads, setAds] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(""); // object URL of the selected file
  const [duration, setDuration] = useState(0); // read from the video metadata
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  const load = () =>
    api("/admin/ads")
      .then(setAds)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  // Release the object URL when the file changes or the component unmounts.
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  function pickFile(e) {
    const f = e.target.files?.[0];
    setError("");
    setDuration(0);
    if (!f) return setFile(null);
    if (f.size > MAX_MB * 1024 * 1024) {
      setError(`影片不能超過 ${MAX_MB}MB`);
      e.target.value = "";
      return setFile(null);
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function submit(e) {
    e.preventDefault();
    if (!file || !duration) return;
    if (duration > MAX_SEC) return setError(`影片不能超過 ${MAX_SEC} 秒`);

    const fd = new FormData();
    fd.append("video", file);
    fd.append("sponsor", form.sponsor);
    fd.append("slogan", form.slogan);
    fd.append("durationSec", String(duration));

    setBusy(true);
    setError("");
    try {
      await apiUpload("/admin/ads", fd);
      setForm(EMPTY);
      setFile(null);
      setPreview("");
      setDuration(0);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(ad) {
    try {
      await api(`/admin/ads/${ad.id}`, { method: "PATCH", body: { active: !ad.active } });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(ad) {
    if (!confirm(`確定要刪除「${ad.sponsor}」這支廣告嗎？`)) return;
    try {
      await api(`/admin/ads/${ad.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="admin-ads">
      <form className="admin-ad-upload" onSubmit={submit}>
        <h3>上傳新廣告</h3>
        <p className="muted-text">
          mp4 或 webm，最長 {MAX_SEC} 秒、最大 {MAX_MB}MB。廣告長度就是觀眾要看的秒數。
        </p>
        <div className="admin-ad-upload-grid">
          <div className="admin-ad-fields">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm"
              onChange={pickFile}
            />
            <input
              className="chat-input-field"
              placeholder="贊助商名稱（必填）"
              maxLength={50}
              required
              value={form.sponsor}
              onChange={(e) => setForm({ ...form, sponsor: e.target.value })}
            />
            <input
              className="chat-input-field"
              placeholder="一句話標語（選填）"
              maxLength={100}
              value={form.slogan}
              onChange={(e) => setForm({ ...form, slogan: e.target.value })}
            />
            <button className="btn-subscribe" disabled={busy || !file || !duration}>
              {busy ? "上傳中…" : duration ? `上傳（${duration} 秒）` : "上傳"}
            </button>
          </div>
          {preview && (
            <video
              className="admin-ad-preview"
              src={preview}
              controls
              muted
              onLoadedMetadata={(e) => setDuration(Math.round(e.currentTarget.duration))}
            />
          )}
        </div>
        {error && <p className="error-message">{error}</p>}
      </form>

      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>影片</th>
              <th>贊助商 / 標語</th>
              <th>秒數</th>
              <th>播放 / 看完</th>
              <th>狀態</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {ads.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty-cell">
                  還沒有廣告，先上傳一支吧
                </td>
              </tr>
            ) : (
              ads.map((ad) => (
                <tr key={ad.id}>
                  <td>
                    <video className="admin-ad-thumb" src={ad.videoUrl} muted preload="metadata" />
                  </td>
                  <td>
                    <strong>{ad.sponsor}</strong>
                    {ad.slogan && <div className="muted-text">{ad.slogan}</div>}
                  </td>
                  <td>{ad.durationSec} 秒</td>
                  <td>
                    {ad.plays} / {ad.completed}
                  </td>
                  <td>
                    <span className={ad.active ? "badge-normal" : "badge-banned"}>
                      {ad.active ? "上架中" : "已下架"}
                    </span>
                  </td>
                  <td className="action-cell">
                    <button className="btn-admin-secondary" onClick={() => toggle(ad)}>
                      {ad.active ? "下架" : "上架"}
                    </button>
                    <button className="btn-admin-danger" onClick={() => remove(ad)}>
                      刪除
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
