import { useEffect, useState } from "react";
import { api } from "../api";
import StreamCard from "../components/StreamCard";

// 當後端尚未啟動時使用的測試用假資料
const FAKE_STREAMS = [
  {
    id: 1,
    title: "test1",
    viewerCount: 142,
    host: { displayName: "小明", username: "xiaoming" },
  },
  {
    id: 2,
    title: "test2",
    viewerCount: 88,
    host: { displayName: "音樂達人", username: "gamer123" },
  },
];

export default function Home() {
  const [streams, setStreams] = useState(FAKE_STREAMS);

  useEffect(() => {
    async function fetchStreams() {
      try {
        const data = await api("/streams");
        if (Array.isArray(data)) {
          setStreams(data);
        }
      } catch (err) {
        // 後端未啟動時維持顯示測試假資料，避免頁面崩潰
      }
    }

    fetchStreams();

    // 每 10 秒自動重新抓取最新直播列表
    const timer = setInterval(fetchStreams, 10000);

    // cleanup 機制：離開頁面時清除計時器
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