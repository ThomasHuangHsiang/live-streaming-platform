import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";
import AdminAds from "../components/AdminAds";

export default function Admin() {
  const { user, setUser, loading } = useAuth();
  const [tab, setTab] = useState("overview"); // overview | streams | users | reports

  // 各分頁資料狀態
  const [overview, setOverview] = useState(null);
  const [streams, setStreams] = useState([]);
  const [users, setUsers] = useState([]);
  const [userQuery, setUserQuery] = useState("");
  const [reports, setReports] = useState([]);
  const [busy, setBusy] = useState(false);

  // 修改虛擬幣狀態
  const [editingCoinUserId, setEditingCoinUserId] = useState(null);
  const [coinInput, setCoinInput] = useState("");

  // 切換分頁時自動載入對應資料
  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    setEditingCoinUserId(null);
    loadTabData(tab);
  }, [tab, user]);

  async function loadTabData(currentTab, query = userQuery) {
    setBusy(true);
    try {
      if (currentTab === "overview") {
        const data = await api("/admin/overview");
        setOverview(data);
      } else if (currentTab === "streams") {
        const data = await api("/admin/streams?status=LIVE");
        setStreams(data.streams || data || []);
      } else if (currentTab === "users") {
        const q = encodeURIComponent(query.trim());
        const data = await api(`/admin/users?q=${q}`);
        setUsers(data.users || data || []);
      } else if (currentTab === "reports") {
        const data = await api("/admin/reports");
        setReports(data.reports || data || []);
      }
    } catch (err) {
      alert(err.message || "載入資料失敗");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="profile-loading">載入中…</div>;

  // 權限檢查：非管理員顯示「沒有權限」
  if (!user || user.role !== "ADMIN") {
    return (
      <div className="admin-no-permission">
        <h2>🚫 沒有權限</h2>
        <p>此頁面僅限平台管理員存取。</p>
      </div>
    );
  }

  // 1. 強制關台
  async function handleTerminate(streamId) {
    if (!window.confirm("確定要關台嗎？")) return;
    try {
      await api(`/admin/streams/${streamId}/terminate`, { method: "POST" });
      loadTabData("streams");
    } catch (err) {
      alert(err.message);
    }
  }

  // 2. 修改使用者虛擬幣
  async function handleSaveCoins(userId) {
    const parsed = Number(coinInput);
    if (coinInput === "" || !Number.isInteger(parsed) || parsed < 0) {
      alert("請輸入 0 以上的整數金額");
      return;
    }
    try {
      const updated = await api(`/admin/users/${userId}/coins`, {
        method: "POST",
        body: { coins: parsed },
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, coins: updated.coins } : u))
      );
      if (Number(user.id) === Number(userId)) {
        setUser((prev) => (prev ? { ...prev, coins: updated.coins } : prev));
      }
      setEditingCoinUserId(null);
    } catch (err) {
      alert(err.message || "修改虛擬幣失敗");
    }
  }

  // 3. 停權 7 天 / 解除停權
  async function handleBan(userId) {
    if (!window.confirm("確定要將此使用者停權 7 天嗎？")) return;
    try {
      await api(`/admin/users/${userId}/ban`, {
        method: "POST",
        body: { days: 7 },
      });
      loadTabData("users");
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleUnban(userId) {
    try {
      await api(`/admin/users/${userId}/unban`, { method: "POST" });
      loadTabData("users");
    } catch (err) {
      alert(err.message);
    }
  }

  // 4. 處理檢舉（駁回 / 停權）
  async function handleResolveReport(reportId, action) {
    if (action === "BAN" && !window.confirm("確定要將被檢舉人停權嗎？")) return;
    try {
      await api(`/admin/reports/${reportId}/resolve`, {
        method: "POST",
        body: { action }, // 對應後端 z.enum(["DISMISS", "BAN"])
      });
      loadTabData("reports");
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="admin-container">
      <div className="admin-header">
        <h1 style={{ color: "#6366f1" }}>🛡️ 平台管理後台</h1>
        <div className="admin-tabs">
          <button
            className={`admin-tab-btn ${tab === "overview" ? "active" : ""}`}
            onClick={() => setTab("overview")}
          >
            總覽
          </button>
          <button
            className={`admin-tab-btn ${tab === "streams" ? "active" : ""}`}
            onClick={() => setTab("streams")}
          >
            直播中
          </button>
          <button
            className={`admin-tab-btn ${tab === "users" ? "active" : ""}`}
            onClick={() => setTab("users")}
          >
            使用者
          </button>
          <button
            className={`admin-tab-btn ${tab === "reports" ? "active" : ""}`}
            onClick={() => setTab("reports")}
          >
            檢舉
          </button>
          <button
            className={`admin-tab-btn ${tab === "ads" ? "active" : ""}`}
            onClick={() => setTab("ads")}
          >
            廣告
          </button>
        </div>
      </div>

      {busy && <p className="muted-text">資料更新中…</p>}

      {/* 分頁 1：總覽（對應後端 usersTotal / liveNow / streamsToday / reportsOpen） */}
      {tab === "overview" && overview && (
        <div className="overview-grid">
          <div className="stat-card">
            <span className="stat-label">註冊人數</span>
            <strong className="stat-value">{overview.usersTotal ?? 0}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">直播中</span>
            <strong className="stat-value highlight-live">{overview.liveNow ?? 0}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">今日直播</span>
            <strong className="stat-value">{overview.streamsToday ?? 0}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">待處理檢舉</span>
            <strong className="stat-value highlight-warn">{overview.reportsOpen ?? 0}</strong>
          </div>
        </div>
      )}

      {/* 分頁 2：直播中 */}
      {tab === "streams" && (
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>標題</th>
                <th>主播</th>
                <th>人數</th>
                <th>開始時間</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {streams.length === 0 ? (
                <tr>
                  <td colSpan="5" className="empty-cell">目前沒有進行中的直播</td>
                </tr>
              ) : (
                streams.map((s) => (
                  <tr key={s.id}>
                    <td>{s.title}</td>
                    <td>{s.host?.displayName || s.host?.username}</td>
                    <td>{s.viewerCount ?? s.peakViewers ?? 0}</td>
                    <td>{new Date(s.startedAt).toLocaleString()}</td>
                    <td>
                      <button
                        className="btn-admin-danger"
                        onClick={() => handleTerminate(s.id)}
                      >
                        強制關台
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 分頁 3：使用者 */}
      {tab === "users" && (
        <div>
          <form
            className="admin-search-bar"
            onSubmit={(e) => {
              e.preventDefault();
              setEditingCoinUserId(null);
              loadTabData("users", userQuery);
            }}
          >
            <input
              className="chat-input-field"
              placeholder="搜尋帳號或名稱..."
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
            />
            <button type="submit" className="chat-btn-send">搜尋</button>
          </form>

          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>帳號</th>
                  <th>名字</th>
                  <th>虛擬幣</th>
                  <th>狀態</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="empty-cell">查無使用者</td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const isBanned = u.bannedUntil && new Date(u.bannedUntil) > new Date();
                    const isEditingCoins = editingCoinUserId === u.id;
                    return (
                      <tr key={u.id}>
                        <td>@{u.username}</td>
                        <td>{u.displayName}</td>
                        <td>
                          {isEditingCoins ? (
                            <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                              <input
                                type="number"
                                min="0"
                                className="chat-input-field"
                                style={{ width: "100px", padding: "4px 8px" }}
                                value={coinInput}
                                onChange={(e) => setCoinInput(e.target.value)}
                              />
                              <button
                                type="button"
                                className="chat-btn-send"
                                style={{ padding: "4px 10px" }}
                                onClick={() => handleSaveCoins(u.id)}
                              >
                                儲存
                              </button>
                              <button
                                type="button"
                                className="btn-admin-secondary"
                                style={{ padding: "4px 10px" }}
                                onClick={() => setEditingCoinUserId(null)}
                              >
                                取消
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                              <span>💰 {u.coins ?? 0}</span>
                              <button
                                type="button"
                                className="btn-admin-secondary"
                                style={{ padding: "2px 8px", fontSize: "0.8rem" }}
                                onClick={() => {
                                  setEditingCoinUserId(u.id);
                                  setCoinInput(String(u.coins ?? 0));
                                }}
                              >
                                修改
                              </button>
                            </div>
                          )}
                        </td>
                        <td>
                          {isBanned ? (
                            <span className="badge-banned">
                              停權至 {new Date(u.bannedUntil).toLocaleDateString()}
                            </span>
                          ) : (
                            <span className="badge-normal">正常</span>
                          )}
                        </td>
                        <td>
                          {isBanned ? (
                            <button
                              className="btn-admin-secondary"
                              onClick={() => handleUnban(u.id)}
                            >
                              解除
                            </button>
                          ) : (
                            <button
                              className="btn-admin-danger"
                              onClick={() => handleBan(u.id)}
                              disabled={u.role === "ADMIN"}
                            >
                              停權 7 天
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 分頁 4：檢舉（對應後端 toReportDTO 的 r.reporter 與 r.target） */}
      {tab === "reports" && (
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>檢舉人</th>
                <th>被檢舉人</th>
                <th>理由</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {reports.length === 0 ? (
                <tr>
                  <td colSpan="4" className="empty-cell">目前沒有待處理的檢舉</td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.id}>
                    <td>{r.reporter?.displayName || r.reporter?.username}</td>
                    <td>{r.target?.displayName || r.target?.username}</td>
                    <td>{r.reason}</td>
                    <td className="action-cell">
                      <button
                        className="btn-admin-secondary"
                        onClick={() => handleResolveReport(r.id, "DISMISS")}
                      >
                        駁回
                      </button>
                      <button
                        className="btn-admin-danger"
                        onClick={() => handleResolveReport(r.id, "BAN")}
                      >
                        停權
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 分頁 5：廣告管理（6-2） */}
      {tab === "ads" && <AdminAds />}
    </div>
  );
}