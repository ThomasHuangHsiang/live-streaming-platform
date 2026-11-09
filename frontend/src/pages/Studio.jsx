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
  const [live, setLive] = useState(null);      // { stream, connection }
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState("");

  if (loading) return <p>載入中…</p>;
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

  if (!live) {
    return (
      <div className="card form">
        <h1>開播</h1>
        {ended && <p>直播已結束，辛苦了！</p>}
        <input placeholder="直播標題" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
        {error && <p className="error">{error}</p>}
        <button disabled={!title.trim()} onClick={start}>開始直播</button>
      </div>
    );
  }

  const { stream, connection } = live;
  return (
    <div className="watch-layout">
      <section>
        <h2>{stream.title} <span className="badge-live">LIVE</span></h2>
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
        {error && <p className="error">{error}</p>}
        <button className="danger" onClick={stop}>結束直播</button>
      </section>
      <ChatBox streamId={stream.id} />
    </div>
  );
}