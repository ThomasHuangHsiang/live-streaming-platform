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

  if (loading) return <div style={{ padding: "20px" }}>載入中...</div>;

  return (
    <div className="profile-page" style={{ padding: "20px", maxWidth: "600px" }}>
      <h1>{profileUser?.displayName || profileUser?.username} 的個人頁</h1>
      <p style={{ color: "#666" }}>@{profileUser?.username}</p>
      <p>簡介：{profileUser?.bio || "尚無簡介"}</p>

      {/* 若該使用者正在直播，顯示連線按鈕 */}
      {liveStream && (
        <div style={{ margin: "20px 0", padding: "16px", background: "#f0fff4", border: "1px solid #68d391", borderRadius: "8px" }}>
          <h3 style={{ margin: "0 0 8px 0" }}>🔴 正在直播中：{liveStream.title}</h3>
          <Link to={`/live/${liveStream.id}`} style={{ display: "inline-block", padding: "6px 16px", background: "#e53e3e", color: "#fff", textDecoration: "none", borderRadius: "4px" }}>
            進入直播間
          </Link>
        </div>
      )}

      {/* 如果是登入者自己的頁面，提供編輯按鈕 */}
      {isSelf && (
        <div style={{ marginTop: "20px" }}>
          {!isEditing ? (
            <button onClick={() => setIsEditing(true)}>編輯個人資料</button>
          ) : (
            <form onSubmit={handleSaveProfile} style={{ border: "1px solid #ccc", padding: "16px", borderRadius: "8px", marginTop: "10px" }}>
              <h3>編輯資料</h3>
              <div style={{ marginBottom: "10px" }}>
                <label>顯示名稱：</label>
                <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              </div>
              <div style={{ marginBottom: "10px" }}>
                <label>個人簡介：</label>
                <textarea value={bio} onChange={(e) => setBio(e.target.value)} style={{ width: "100%", height: "60px" }} />
              </div>
              {error && <p style={{ color: "red" }}>{error}</p>}
              <div>
                <button type="submit">儲存</button>
                <button type="button" onClick={() => setIsEditing(false)} style={{ marginLeft: "10px" }}>取消</button>
              </div>
            </form>
          )}
        </div>
      )}

      <h3 style={{ marginTop: "30px" }}>歷史直播紀錄</h3>
      {pastStreams.length === 0 ? <p style={{ color: "#888" }}>尚無歷史直播紀錄</p> : (
        <ul>
          {pastStreams.map((s) => <li key={s.id}>{s.title}</li>)}
        </ul>
      )}
    </div>
  );
}