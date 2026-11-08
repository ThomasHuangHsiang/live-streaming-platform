import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(form.username, form.password);
      navigate("/");
    } catch (err) {
      setError(err.message);   // 直接顯示後端給的中文訊息
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={onSubmit}>
      <h1>登入</h1>
      <input placeholder="帳號" value={form.username}
        onChange={(e) => setForm({ ...form, username: e.target.value })} />
      <input type="password" placeholder="密碼" value={form.password}
        onChange={(e) => setForm({ ...form, password: e.target.value })} />
      {error && <p className="error">{error}</p>}
      <button disabled={busy}>{busy ? "登入中…" : "登入"}</button>
      <p>還沒有帳號？<Link to="/register">註冊</Link></p>
    </form>
  );
}