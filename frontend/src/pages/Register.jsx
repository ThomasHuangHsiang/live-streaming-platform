import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

// 1. 放在元件外面（定義國家代碼與語系翻譯器）
const COUNTRIES = ["TW", "HK", "MO", "CN", "JP", "KR", "MY", "SG", "US", "OTHER"];
const regionName = new Intl.DisplayNames(["zh-TW"], { type: "region" });

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  // 2. form 的初始狀態，包含必要的額外三個欄位：gender, birthYear, country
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

    // 驗證三個新增欄位不能為空
    if (!form.gender || !form.birthYear || !form.country) {
      return setError("請填寫所有欄位（性別、出生年、國家/地區）");
    }

    setBusy(true);
    try {
      // 呼叫 register 時，記得將 birthYear 轉為數字數字（Number）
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
    <form className="card form" onSubmit={onSubmit}>
      <h1>註冊</h1>

      <input
        placeholder="帳號"
        value={form.username}
        onChange={(e) => setForm({ ...form, username: e.target.value })}
      />

      <input
        type="password"
        placeholder="密碼"
        value={form.password}
        onChange={(e) => setForm({ ...form, password: e.target.value })}
      />

      <input
        placeholder="顯示名稱 (暱稱)"
        value={form.displayName}
        onChange={(e) => setForm({ ...form, displayName: e.target.value })}
      />

      {/* 3. 新增的下拉選單：性別 */}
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

      {/* 4. 新增的數字輸入框：出生年 */}
      <input
        type="number"
        placeholder="出生年（例如 2003）"
        min="1926"
        max={new Date().getFullYear()}
        value={form.birthYear}
        onChange={(e) => setForm({ ...form, birthYear: e.target.value })}
      />

      {/* 5. 新增的下拉選單：國家/地區 */}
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

      {error && <p className="error">{error}</p>}

      <button disabled={busy}>{busy ? "處理中..." : "註冊"}</button>

      <small style={{ display: "block", marginTop: "10px", color: "#666" }}>
        性別、年齡、國家/地區只用於統計，主播只會看到總人數，看不到個人資料。
      </small>

      <p>
        已有帳號？<Link to="/login">登入</Link>
      </p>
    </form>
  );
}