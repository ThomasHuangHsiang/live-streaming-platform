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
    return () => { cancelled = true; };
  }, [id, user?.id]);

  // 主播結束時收到通知
  useEffect(() => {
    const onEnded = (d) => d.streamId === id && setEnded(true);
    socket.on("stream:ended", onEnded);
    return () => socket.off("stream:ended", onEnded);
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!stream) return <p>載入中…</p>;

  return (
    <div className="watch-layout">
      <section>
        <h2>{stream.title}</h2>
        <p className="muted">主播：{stream.host.displayName}</p>
        {ended ? (
          <div className="stage ended">直播已結束</div>
        ) : connection ? (
          <LiveKitRoom data-lk-theme="default" serverUrl={connection.livekitUrl} token={connection.token}
            connect video={false} audio={false}>
            <StageView />
            <RoomAudioRenderer />
            <StartAudio label="點這裡開啟聲音" />
          </LiveKitRoom>
        ) : (
          <div className="stage">連線中…</div>
        )}
      </section>
      <ChatBox streamId={id} />
    </div>
  );
}