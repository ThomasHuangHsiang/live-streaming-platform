import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";
import SubscribeButton from "../components/SubscribeButton";
import PerksEditor from "../components/PerksEditor";

export default function Profile() {
  const { username } = useParams();
  const { user: currentUser, setUser } = useAuth();

  const [profileUser, setProfileUser] = useState(null);
  const [liveStream, setLiveStream] = useState(null);
  const [pastStreams, setPastStreams] = useState([]);
  const [loading, setLoading] = useState(true);

  // Edit form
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
      } catch {
        setProfileUser(null);
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, [username]);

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
  if (!profileUser) return <div className="profile-loading">找不到這個使用者</div>;

  const firstLetter = (profileUser?.displayName || profileUser?.username || "U")[0].toUpperCase();

  return (
    <div className="profile-page-wrapper">
      <section className="profile-hero">
        <div className="profile-hero-main">
          <div className="profile-avatar-large">{firstLetter}</div>
          <div className="profile-identity">
            <div className="profile-name-row">
              <h1 className="profile-display-name">
                {profileUser?.displayName || profileUser?.username}
              </h1>
              <span className="profile-username-tag">@{profileUser?.username}</span>
            </div>
            <p className="profile-bio-text">{profileUser?.bio || "這傢伙很懶，什麼都沒留下..."}</p>
            {profileUser?.id && <SubscribeButton streamerId={profileUser.id} />}
          </div>
        </div>

        {liveStream && (
          <div className="hero-live-badge">
            <span className="live-text">
              <span className="live-dot"></span> 直播中：{liveStream.title}
            </span>
            {isSelf ? (
              <Link to="/studio" className="btn-enter-live">
                回到控制台
              </Link>
            ) : (
              <Link to={`/live/${liveStream.id}`} className="btn-enter-live">
                進入直播間
              </Link>
            )}
          </div>
        )}

        {isSelf && !isEditing && (
          <button className="btn-edit-toggle" onClick={() => setIsEditing(true)}>
            ✏️ 編輯資料
          </button>
        )}
      </section>

      <div className="profile-content-grid">
        {isSelf && (
          <div className="profile-panel">
            <PerksEditor />
          </div>
        )}
        {isSelf && isEditing && (
          <div className="profile-panel">
            <div className="panel-header">
              <h3 className="panel-title">✏️ 編輯個人資料</h3>
            </div>
            <form className="auth-form" onSubmit={handleSaveProfile}>
              <div className="form-group">
                <label>顯示名稱</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>個人簡介</label>
                <textarea
                  className="edit-form-textarea"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </div>
              {error && <p className="error-message">{error}</p>}
              <div className="form-actions">
                <button type="submit" className="btn-submit">
                  儲存變更
                </button>
                <button type="button" className="btn-cancel" onClick={() => setIsEditing(false)}>
                  取消
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="profile-panel">
          <div className="panel-header">
            <h3 className="panel-title">🎬 歷史直播紀錄</h3>
            <span className="stream-count">共 {pastStreams.length} 場</span>
          </div>

          {pastStreams.length === 0 ? (
            <div className="empty-streams">
              <p>尚無歷史直播紀錄</p>
            </div>
          ) : (
            <div className="past-streams-grid">
              {pastStreams.map((s) => (
                <div key={s.id} className="past-stream-card">
                  <h4 className="past-stream-title">📹 {s.title}</h4>
                  <span className="past-stream-date">
                    {s.startedAt ? new Date(s.startedAt).toLocaleDateString() : "近期直播"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
