import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { socket } from "../socket";

export default function AdOverlay({ streamId, onPlayingChange }) {
  const [current, setCurrent] = useState(null); // { ad, impressionId }
  const [left, setLeft] = useState(0); // seconds remaining
  const [muted, setMuted] = useState(false);
  const playingRef = useRef(false); // ignore new ads while one is playing
  const videoRef = useRef(null);

  function play(data) {
    if (!data?.ad || playingRef.current) return;
    playingRef.current = true;
    setCurrent(data);
    setLeft(data.ad.durationSec);
    onPlayingChange?.(true);
  }

  // Pre-roll on entry, plus ad breaks triggered by the host
  useEffect(() => {
    api("/ads/preroll", { method: "POST", body: { streamId } })
      .then(play)
      .catch(() => {});
    socket.on("ad:start", play);
    return () => socket.off("ad:start", play);
  }, [streamId]);

  // Try to play with sound. If the browser blocks autoplay, play muted and offer an unmute button.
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

  // Count down each second; at zero, report completion and close the overlay.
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
        <button className="ad-unmute" onClick={unmute}>
          🔊 開啟廣告聲音
        </button>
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
