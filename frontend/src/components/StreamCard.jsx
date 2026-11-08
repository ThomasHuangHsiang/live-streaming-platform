import { Link } from "react-router-dom";

export default function StreamCard({ stream }) {
  return (
    <div className="stream-card" style={{ border: "1px solid #ddd", borderRadius: "8px", overflow: "hidden" }}>
      <Link to={`/live/${stream.id}`} style={{ textDecoration: "none", color: "inherit" }}>
        <div className="stream-thumbnail" style={{ background: "#222", height: "160px", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
          <span style={{ position: "absolute", top: "10px", left: "10px", background: "#e53e3e", color: "#fff", padding: "2px 8px", borderRadius: "4px", fontSize: "12px", fontWeight: "bold" }}>
            LIVE
          </span>
          影音預覽區
        </div>
      </Link>
      <div className="stream-info" style={{ padding: "12px" }}>
        <h3 style={{ margin: "0 0 8px 0" }}>{stream.title}</h3>
        <p style={{ margin: "4px 0", color: "#555" }}>主播：{stream.host?.displayName || stream.host?.username || "未知主播"}</p>
        <p style={{ margin: "4px 0", color: "#888", fontSize: "14px" }}>👁️ 觀看人數：{stream.viewerCount ?? 0} 人</p>
      </div>
    </div>
  );
}