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
    <nav className="navbar">
      {/* 左邊：網站名稱（點擊回到首頁） */}
      <div className="nav-brand">
        <Link to="/">LiveStream Platform</Link>
      </div>

      {/* 右邊：依登入狀態切換顯示內容 */}
      <div className="nav-menu">
        {user ? (
          // 已登入狀態
          <>
            <Link to="/studio" className="nav-item">
              開播
            </Link>
            
            <span className="nav-item coins">
              💰 {user.coins ?? 0}
            </span>

            <Link to={`/u/${user.username}`} className="nav-item user-name">
              {user.displayName || user.username}
            </Link>

            {/* 若身分為 ADMIN，額外顯示管理後台入口 */}
            {user.role === "ADMIN" && (
              <Link to="/admin" className="nav-item admin-link">
                管理後台
              </Link>
            )}

            <button onClick={handleLogout} className="btn-logout">
              登出
            </button>
          </>
        ) : (
          // 未登入狀態
          <>
            <Link to="/login" className="nav-item">
              登入
            </Link>
            <Link to="/register" className="nav-item btn-register">
              註冊
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}