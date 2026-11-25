import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { socket } from "../socket";

export default function AdOverlay({ streamId, onPlayingChange }) {
  const [current, setCurrent] = useState(null);   // { ad, impressionId }
  const [left, setLeft] = useState(0);            // 還剩幾秒
  const [muted, setMuted] = useState(false);
  const playingRef = useRef(false);               // 正在播就不接新的，避免疊在一起
  const videoRef = useRef(null);

  function play(data) {
    if (!data?.ad || playingRef.current) return;
    playingRef.current = true;
    setCurrent(data);
    setLeft(data.ad.durationSec);
    onPlayingChange?.(true);
  }

  // 開場廣告 + 主播插播
  useEffect(() => {
    api("/ads/preroll", { method: "POST", body: { streamId } }).then(play).catch(() => {});
    socket.on("ad:start", play);
    return () => socket.off("ad:start", play);
  }, [streamId]);

  // 先試著有聲音播放；瀏覽器擋下來的話改成靜音播，並顯示「開啟聲音」按鈕
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    setMuted(false);
    v.play().catch(() => {
      v.muted = true;
      setMuted(true);
      v.play().catch(() => {});
    });
  }, [current?.impressionId]);

  // 每秒倒數；到 0 就回報看完、關掉遮罩
  useEffect(() => {
    if (!current) return;
    if (left <= 0) {
      api(`/ads/impressions/${current.impressionId}/complete`, { method: "POST" }).catch(() => {});
      playingRef.current = false;
      setCurrent(null);
      onPlayingChange?.(false);
      return;
    }
    const timer = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [current, left]);

  function unmute() {
    if (!videoRef.current) return;
    videoRef.current.muted = false;
    setMuted(false);
  }

  if (!current) return null;
  const { ad } = current;
  return (
    <div className="ad-overlay">
      <video ref={videoRef} className="ad-video" src={ad.videoUrl} playsInline />
      <span className="ad-tag">廣告</span>
      {muted && (
        <button className="ad-unmute" onClick={unmute}>🔊 開啟廣告聲音</button>
      )}
      <div className="ad-footer">
        <div>
          <strong className="ad-sponsor">{ad.sponsor}</strong>
          {ad.slogan && <span className="ad-slogan">{ad.slogan}</span>}
        </div>
        <div className="ad-footer-right">
          <span className="ad-countdown">{left} 秒後回到直播</span>
          <span className="ad-hint">訂閱主播即可免看廣告</span>
        </div>
      </div>
    </div>
  );
}
