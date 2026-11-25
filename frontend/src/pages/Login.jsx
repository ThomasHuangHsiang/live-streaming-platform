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
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h1 className="auth-title">登入</h1>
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

          {error && <p className="error-message">{error}</p>}

          <button className="btn-submit" disabled={busy}>
            {busy ? "登入中…" : "登入"}
          </button>

          <p className="auth-footer">
            還沒有帳號？<Link to="/register">立即註冊</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
