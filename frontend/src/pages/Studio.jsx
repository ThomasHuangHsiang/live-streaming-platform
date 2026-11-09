import { useState } from "react";
import { Navigate } from "react-router-dom";
import { LiveKitRoom, ControlBar, RoomAudioRenderer } from "@livekit/components-react";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";
import StageView from "../components/StageView";
import ChatBox from "../components/ChatBox";

export default function Studio() {
  const { user, loading } = useAuth();
  const [title, setTitle] = useState("");
  const [live, setLive] = useState(null); // { stream, connection }
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState("");

  if (loading) return <div className="profile-loading">載入中…</div>;
  if (!user) return <Navigate to="/login" />;

  async function start() {
    setError("");
    try {
      setLive(await api("/streams", { method: "POST", body: { title } }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function stop() {
    await api(`/streams/${live.stream.id}/end`, { method: "POST" }).catch(() => {});
    setLive(null);
    setEnded(true);
  }

  // 尚未開播介面
  if (!live) {
    return (
      <div className="studio-container studio-setup-wrapper">
        <div className="studio-setup-card">
          <h1 className="studio-setup-title">🎥 開播工作室</h1>
          <p className="studio-setup-subtitle">設定直播標題並準備向全世界播送你的精采內容</p>

          {ended && <div className="ended-banner">🎉 直播已成功結束，辛苦了！</div>}

          <form
            className="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim()) start();
            }}
          >
            <div className="form-group">
              <label>直播標題</label>
              <input
                placeholder="例如：🎮 英雄聯盟高分段實況中！"
                value={title}
                maxLength={100}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            {error && <p className="error-message">{error}</p>}

            <button type="submit" className="btn-submit" disabled={!title.trim()}>
              開始直播
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 開播中介面
  const { stream, connection } = live;
  return (
    <div className="studio-container">
      <div className="watch-layout">
        <section>
          {/* 直播頂部資訊與控制欄 */}
          <div className="studio-live-header">
            <h2 className="studio-live-title">
              <span className="live-dot"></span>
              {stream.title}
            </h2>
            <button className="btn-end-stream" onClick={stop}>
              ⏹️ 結束直播
            </button>
          </div>

          {/* LiveKit 主舞台區塊 */}
          <div className="stage-wrapper">
            <LiveKitRoom
              data-lk-theme="default"
              serverUrl={connection.livekitUrl}
              token={connection.token}
              connect
              video
              audio
              onDisconnected={() => setError("與直播伺服器斷線了")}
            >
              <StageView />
              <ControlBar controls={{ camera: true, microphone: true, screenShare: false, leave: false }} />
              <RoomAudioRenderer />
            </LiveKitRoom>
          </div>

          {error && <p className="error-message">{error}</p>}
        </section>

        {/* 帶有淡入/滑入動畫的聊天室 */}
        <div className="studio-chat-animated">
          <ChatBox streamId={stream.id} />
        </div>
      </div>
    </div>
  );
}