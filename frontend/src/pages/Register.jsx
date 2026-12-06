import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

const COUNTRIES = ["TW", "HK", "MO", "CN", "JP", "KR", "MY", "SG", "US", "OTHER"];
const regionName = new Intl.DisplayNames(["zh-TW"], { type: "region" });
const THIS_YEAR = new Date().getFullYear();

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    username: "",
    password: "",
    displayName: "",
    gender: "",
    birthYear: "",
    country: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");

    if (!form.gender || !form.birthYear || !form.country) {
      return setError("請填寫所有欄位（性別、出生年、國家/地區）");
    }

    setBusy(true);
    try {
      await register({
        ...form,
        birthYear: Number(form.birthYear),
      });
      navigate("/");
    } catch (err) {
      setError(err.message || "註冊失敗，請再試一次");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h1 className="auth-title">註冊</h1>
        <form className="auth-form" onSubmit={onSubmit}>
          <div className="form-group">
            <label>帳號</label>
            <input
              placeholder="請輸入帳號"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label>密碼</label>
            <input
              type="password"
              placeholder="請輸入密碼"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label>顯示名稱 (暱稱)</label>
            <input
              placeholder="請輸入顯示名稱"
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label>性別</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
            >
              <option value="">請選擇性別</option>
              <option value="MALE">男</option>
              <option value="FEMALE">女</option>
              <option value="OTHER">其他</option>
              <option value="UNDISCLOSED">不透露</option>
            </select>
          </div>

          <div className="form-group">
            <label>出生年份</label>
            <input
              type="number"
              placeholder="請使用西元年份"
              min={THIS_YEAR - 100}
              max={THIS_YEAR}
              value={form.birthYear}
              onChange={(e) => setForm({ ...form, birthYear: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label>國家／地區</label>
            <select
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
            >
              <option value="">請選擇國家／地區</option>
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c === "OTHER" ? "其他" : regionName.of(c)}
                </option>
              ))}
            </select>
          </div>

          {error && <p className="error-message">{error}</p>}

          <button className="btn-submit" disabled={busy}>
            {busy ? "處理中..." : "註冊"}
          </button>

          <p className="privacy-notice">
            🔒 性別、年齡、國家/地區只用於統計，主播只會看到總人數，看不到個人資料。
          </p>

          <p className="auth-footer">
            已有帳號？<Link to="/login">直接登入</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
