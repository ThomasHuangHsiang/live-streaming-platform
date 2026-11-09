import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

export default function Profile() {
  const { username } = useParams();
  const { user: currentUser, setUser } = useAuth();

  const [profileUser, setProfileUser] = useState(null);
  const [liveStream, setLiveStream] = useState(null);
  const [pastStreams, setPastStreams] = useState([]);
  const [loading, setLoading] = useState(true);

  // 編輯個人資料表單狀態
  const [isEditing, setIsEditing] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [error, setError] = useState("");

  const isSelf = currentUser?.username === username;

  useEffect(() => {
    async function loadProfile() {
      setLoading(true);
      try {
        const data = await api(`/users/${username}`);
        setProfileUser(data.user);
        setLiveStream(data.liveStream);
        setPastStreams(data.pastStreams || []);
        setDisplayName(data.user?.displayName || "");
        setBio(data.user?.bio || "");
      } catch (err) {
        // 後端未啟動時的假資料備援
        setProfileUser({
          username: username,
          displayName: isSelf ? currentUser?.displayName || username : `使用者_${username}`,
          bio: "這是個人簡介測試文字...",
        });
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, [username, isSelf, currentUser]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setError("");
    try {
      const updatedUser = await api("/me", {
        method: "PATCH",
        body: { displayName, bio },
      });
      setUser(updatedUser);
      setProfileUser(updatedUser);
      setIsEditing(false);
    } catch (err) {
      setError(err.message || "更新失敗");
    }
  }

  if (loading) return <div className="profile-loading">載入中...</div>;

  return (
    <div className="profile-container">
      <div className="profile-card">
        {/* 用戶基本資訊區塊 */}
        <div className="profile-header">
          <div className="profile-title-group">
            <h1 className="profile-name">
              {profileUser?.displayName || profileUser?.username}
            </h1>
            <span className="profile-username">@{profileUser?.username}</span>
          </div>
          <div className="profile-bio">
            {profileUser?.bio || "尚無個人簡介"}
          </div>
        </div>

        {/* 若該使用者正在直播，顯示提示與連線按鈕 */}
        {liveStream && (
          <div className="live-banner">
            <div className="live-banner-info">
              <h3>🔴 正在直播中：{liveStream.title}</h3>
            </div>
            <Link to={`/live/${liveStream.id}`} className="btn-enter-live">
              進入直播間
            </Link>
          </div>
        )}

        {/* 登入者本人時顯示的編輯區塊 */}
        {isSelf && (
          <div className="edit-section">
            {!isEditing ? (
              <button
                className="btn-edit-toggle"
                onClick={() => setIsEditing(true)}
              >
                ✏️ 編輯個人資料
              </button>
            ) : (
              <form className="edit-form" onSubmit={handleSaveProfile}>
                <h3>編輯個人資料</h3>
                <div className="form-group">
                  <label>顯示名稱</label>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group" style={{ marginTop: "12px" }}>
                  <label>個人簡介</label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                </div>
                {error && <p className="error-message">{error}</p>}
                <div className="form-actions">
                  <button type="submit" className="btn-submit">
                    儲存
                  </button>
                  <button
                    type="button"
                    className="btn-cancel"
                    onClick={() => setIsEditing(false)}
                  >
                    取消
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* 歷史直播紀錄 */}
        <div className="past-streams-section">
          <h3 className="section-title">歷史直播紀錄</h3>
          {pastStreams.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: "0.9rem" }}>
              尚無歷史直播紀錄
            </p>
          ) : (
            <ul className="past-streams-list">
              {pastStreams.map((s) => (
                <li key={s.id} className="past-stream-item">
                  📹 {s.title}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}