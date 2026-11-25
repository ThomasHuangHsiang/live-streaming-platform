import { useEffect, useState } from "react";
import { api } from "../api";
import StreamCard from "../components/StreamCard";

export default function Home() {
  const [streams, setStreams] = useState([]);

  useEffect(() => {
    async function fetchStreams() {
      try {
        const data = await api("/streams");
        if (Array.isArray(data)) {
          setStreams(data);
        }
      } catch {
        setStreams([]);
      }
    }

    fetchStreams();

    // Refresh every 10 seconds.
    const timer = setInterval(fetchStreams, 10000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="home-container">
      <div className="home-header">
        <h2 className="home-title">
          <span className="live-dot"></span> 熱門直播
        </h2>
        <span className="stream-count">共 {streams.length} 個直播間</span>
      </div>

      {streams.length === 0 ? (
        <div className="empty-streams">
          <p>目前沒有人在直播</p>
        </div>
      ) : (
        <div className="stream-grid">
          {streams.map((stream) => (
            <StreamCard key={stream.id} stream={stream} />
          ))}
        </div>
      )}
    </div>
  );
}
