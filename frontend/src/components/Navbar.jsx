import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { socket } from "../socket";
import { useAuth } from "../auth/AuthContext";

const TOPUP_OPTIONS = [100, 500, 1000, 5000];

export default function Navbar() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [myLiveStream, setMyLiveStream] = useState(null);
  const [showTopup, setShowTopup] = useState(false);
  const [selectedAmount, setSelectedAmount] = useState(500);
  const [busy, setBusy] = useState(false);

  async function handleTopup() {
    if (busy) return;
    setBusy(true);
    try {
      const data = await api("/me/topup", {
        method: "POST",
        body: { amount: selectedAmount },
      });
      setUser((prev) => (prev ? { ...prev, coins: data.coins } : prev));
      setShowTopup(false);
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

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

  // 收到打賞或餘額變動時，即時更新導覽列的虛擬幣
  useEffect(() => {
    if (!user) return;

    const onCoinsUpdated = (data) => {
      if (typeof data?.coins === "number") {
        setUser((prev) => (prev ? { ...prev, coins: data.coins } : prev));
      }
    };

    const onDonationNew = (d) => {
      if (d?.from?.id !== user.id) {
        api("/me")
          .then((me) => setUser(me))
          .catch(() => {});
      }
    };

    socket.on("coins:updated", onCoinsUpdated);
    socket.on("donation:new", onDonationNew);

    return () => {
      socket.off("coins:updated", onCoinsUpdated);
      socket.off("donation:new", onDonationNew);
    };
  }, [user, setUser]);

  // 按 ESC 關閉儲值視窗
  useEffect(() => {
    if (!showTopup) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !busy) setShowTopup(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showTopup, busy]);

  function handleLogout() {
    logout();
    setMyLiveStream(null);
    setShowTopup(false);
    navigate("/login");
  }

  const currentCoins = user?.coins ?? 0;

  return (
    <>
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

              <button
                type="button"
                className="nav-item coins coin-btn"
                onClick={() => setShowTopup(true)}
                title="點擊儲值虛擬幣"
              >
                💰 {currentCoins} <span className="coin-plus">+</span>
              </button>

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

      {/* 儲值彈出視窗 */}
      {user &&
        showTopup &&
        createPortal(
          <div
            className="topup-modal-backdrop"
            onClick={() => !busy && setShowTopup(false)}
          >
            <div
              className="topup-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="topup-modal-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topup-modal-header">
                <h3 id="topup-modal-title">💰 儲值虛擬幣</h3>
                <button
                  type="button"
                  className="topup-modal-close"
                  onClick={() => !busy && setShowTopup(false)}
                  aria-label="關閉"
                >
                  ✕
                </button>
              </div>

              <p className="topup-modal-subtitle">
                選擇要加值的虛擬幣數量（模擬儲值測試用）
              </p>

              <div className="topup-balance-box">
                <div>
                  <span className="topup-balance-label">目前餘額</span>
                  <strong className="topup-balance-value">
                    {currentCoins.toLocaleString()} 幣
                  </strong>
                </div>
                <span className="topup-balance-arrow">→</span>
                <div>
                  <span className="topup-balance-label">儲值後餘額</span>
                  <strong className="topup-balance-value highlight">
                    {(currentCoins + selectedAmount).toLocaleString()} 幣
                  </strong>
                </div>
              </div>

              <div className="topup-option-grid">
                {TOPUP_OPTIONS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={busy}
                    className={`topup-option-card ${
                      selectedAmount === amt ? "active" : ""
                    }`}
                    onClick={() => setSelectedAmount(amt)}
                  >
                    <span className="topup-option-amount">
                      +{amt.toLocaleString()}
                    </span>
                    <span className="topup-option-unit">虛擬幣</span>
                  </button>
                ))}
              </div>

              <div className="topup-modal-actions">
                <button
                  type="button"
                  className="topup-btn-cancel"
                  disabled={busy}
                  onClick={() => setShowTopup(false)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="topup-btn-confirm"
                  disabled={busy}
                  onClick={handleTopup}
                >
                  {busy
                    ? "儲值中..."
                    : `確認儲值 +${selectedAmount.toLocaleString()} 幣`}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}