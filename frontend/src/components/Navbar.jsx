import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <header className="navbar">
      {/* 左側：品牌標題 */}
      <div className="nav-brand">
        <Link to="/">LiveStream Platform</Link>
      </div>

      {/* 右側：選單與狀態 */}
      <nav className="nav-menu">
        {user ? (
          <>
            <Link to="/studio" className="nav-item">
              🎥 開播
            </Link>

            <span className="nav-item coins" title="目前虛擬幣">
              💰 {user.coins ?? 0}
            </span>

            <Link to={`/u/${user.username}`} className="nav-item user-name">
              👤 {user.displayName || user.username}
            </Link>

            {user.role === "ADMIN" && (
              <Link to="/admin" className="nav-item admin-link">
                ⚙️ 管理後台
              </Link>
            )}

            <button onClick={handleLogout} className="btn-logout">
              登出
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="nav-item">
              登入
            </Link>
            <Link to="/register" className="nav-item btn-register">
              註冊
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}