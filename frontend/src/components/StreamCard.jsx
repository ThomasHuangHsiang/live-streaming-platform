import { Link } from "react-router-dom";

export default function StreamCard({ stream }) {
  return (
    <div className="stream-card">
      <Link to={`/live/${stream.id}`} className="stream-card-link">
        <div className="stream-thumbnail">
          <span className="stream-live-tag">LIVE</span>
          影音預覽區
        </div>
      </Link>
      <div className="stream-info">
        <h3 className="stream-card-title">{stream.title}</h3>
        <p className="stream-card-host">
          主播：{stream.host?.displayName || stream.host?.username || "未知主播"}
        </p>
        <p className="stream-card-viewers">👁️ 觀看人數：{stream.viewerCount ?? 0} 人</p>
      </div>
    </div>
  );
}
