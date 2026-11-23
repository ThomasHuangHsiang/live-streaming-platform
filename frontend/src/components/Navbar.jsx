import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [myLiveStream, setMyLiveStream] = useState(null);

  useEffect(() => {
    if (!user) {
      setMyLiveStream(null);
      return;
    }

    api("/streams/mine")
      .then((data) => {
        const active = data?.stream || (data?.id ? data : null);
        setMyLiveStream(active?.status === "LIVE" ? active : null);
      })
      .catch(() => setMyLiveStream(null));
  }, [user, location.pathname]);

  function handleLogout() {
    logout();
    setMyLiveStream(null);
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
            {myLiveStream ? (
              <Link to="/studio" className="nav-live-badge">
                🔴 直播中・回到控制台
              </Link>
            ) : (
              <Link to="/studio" className="nav-item">
                🎥 開播
              </Link>
            )}

            <Link to="/dashboard" className="nav-item">
              📊 我的數據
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