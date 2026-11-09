import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { LiveKitRoom, RoomAudioRenderer, StartAudio } from "@livekit/components-react";
import { api } from "../api";
import { socket } from "../socket";
import { useAuth } from "../auth/AuthContext";
import StageView from "../components/StageView";
import ChatBox from "../components/ChatBox";

export default function Watch() {
  const id = Number(useParams().streamId);
  const { user } = useAuth();
  const [stream, setStream] = useState(null);
  const [connection, setConnection] = useState(null);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState("");

  // 取得直播資訊和觀眾通行證；登入狀態改變時重拿
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await api(`/streams/${id}`);
        if (cancelled) return;
        setStream(s);
        if (s.status !== "LIVE") return setEnded(true);
        const c = await api(`/streams/${id}/viewer-token`, { method: "POST" });
        if (!cancelled) setConnection(c);
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, user?.id]);

  // 主播結束時收到通知
  useEffect(() => {
    const onEnded = (d) => d.streamId === id && setEnded(true);
    socket.on("stream:ended", onEnded);
    return () => socket.off("stream:ended", onEnded);
  }, [id]);

  if (error)
    return (
      <div className="watch-container">
        <p className="error-message">{error}</p>
      </div>
    );
  if (!stream) return <div className="profile-loading">載入中…</div>;

  return (
    <div className="watch-container">
      <div className="watch-layout">
        <section>
          {/* 直播頂部資訊欄 */}
          <div className="watch-stream-header">
            <h2 className="watch-stream-title">
              {!ended && <span className="live-dot"></span>}
              {stream.title}
            </h2>
            <div className="watch-host-info">
              <span>主播：</span>
              <span className="watch-host-name">{stream.host.displayName}</span>
            </div>
          </div>

          {/* 影音主舞台區塊 */}
          <div className="stage-wrapper">
            {ended ? (
              <div className="stage-ended-cover">
                <h3>🚫 直播已結束</h3>
                <p>主播已關閉直播間，感謝你的觀看！</p>
              </div>
            ) : connection ? (
              <LiveKitRoom
                data-lk-theme="default"
                serverUrl={connection.livekitUrl}
                token={connection.token}
                connect
                video={false}
                audio={false}
              >
                <StageView />
                <RoomAudioRenderer />
                <StartAudio label="🔊 點這裡開啟聲音" />
              </LiveKitRoom>
            ) : (
              <div className="stage-loading-cover">⚡ 正在連線至直播間…</div>
            )}
          </div>
        </section>

        {/* 右側聊天室（沿用 Studio 同款 slideInRight 滑入動畫） */}
        <div className="studio-chat-animated">
          <ChatBox streamId={id} />
        </div>
      </div>
    </div>
  );
}