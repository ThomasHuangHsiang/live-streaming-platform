import { useEffect, useState } from "react";
import { api } from "../api";
import StreamCard from "../components/StreamCard";

// 後端尚未對接完成時的測試用假資料
const FAKE_STREAMS = [
  {
    id: 1,
    title: "歡迎來到直播間 1",
    viewerCount: 12,
    host: { displayName: "小明", username: "xiaoming" },
  },
  {
    id: 2,
    title: "遊戲實況中！",
    viewerCount: 88,
    host: { displayName: "遊戲達人", username: "gamer123" },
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
    <div className="home-page" style={{ padding: "20px" }}>
      <h2>熱門直播</h2>

      {streams.length === 0 ? (
        <p>目前沒有人在直播</p>
      ) : (
        <div className="stream-list" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "20px", marginTop: "16px" }}>
          {streams.map((stream) => (
            <StreamCard key={stream.id} stream={stream} />
          ))}
        </div>
      )}
    </div>
  );
}