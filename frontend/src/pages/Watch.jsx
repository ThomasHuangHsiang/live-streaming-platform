import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { LiveKitRoom, RoomAudioRenderer, StartAudio } from "@livekit/components-react";
import { api } from "../api";
import { socket } from "../socket";
import { useAuth } from "../auth/AuthContext";
import StageView from "../components/StageView";
import ChatBox from "../components/ChatBox";
import DonationOverlay from "../components/DonationOverlay";
import FloatingReactions from "../components/FloatingReactions";
import SubscribeButton from "../components/SubscribeButton";
import PollCard from "../components/PollCard";
import RaffleCard from "../components/RaffleCard";
import AdOverlay from "../components/AdOverlay";

export default function Watch() {
  const id = Number(useParams().streamId);
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const [stream, setStream] = useState(null);
  const [connection, setConnection] = useState(null);
  const [adPlaying, setAdPlaying] = useState(false);   // 6-2 廣告播放中，直播靜音
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState("");

  // 全螢幕狀態與舞台容器 ref
  const stageRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // 檢舉功能狀態
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportMsg, setReportMsg] = useState("");
  const [reporting, setReporting] = useState(false);

  // 4-18 打賞功能狀態
  const [showDonatePanel, setShowDonatePanel] = useState(false);
  const [donateAmount, setDonateAmount] = useState(10);
  const [donateMessage, setDonateMessage] = useState("");
  const [donateError, setDonateError] = useState("");
  const [donating, setDonating] = useState(false);

  // 4-22 忠誠點數狀態
  const [loyalty, setLoyalty] = useState(null);

  // 監聽瀏覽器全螢幕狀態變化（包含按 ESC 退出）
  useEffect(() => {
    const onFullscreenChange = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl && fsEl === stageRef.current));
    };

    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    };
  }, []);

  async function toggleFullscreen() {
    const el = stageRef.current;
    if (!el) return;

    try {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      } else {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
    } catch (err) {
      console.error("切換全螢幕失敗:", err);
    }
  }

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

  // 4-22 取得當前主播頻道的忠誠點數，並監聽 points:updated 即時更新
  useEffect(() => {
    const hostId = stream?.host?.id;
    if (!user || !hostId) {
      setLoyalty(null);
      return;
    }

    let cancelled = false;
    api(`/channels/${hostId}/points`)
      .then((data) => {
        if (!cancelled) setLoyalty(data);
      })
      .catch(() => {});

    const onPointsUpdated = (data) => {
      if (Number(data.streamerId) === Number(hostId)) {
        setLoyalty({ points: data.points, level: data.level });
      }
    };

    socket.on("points:updated", onPointsUpdated);
    return () => {
      cancelled = true;
      socket.off("points:updated", onPointsUpdated);
    };
  }, [user?.id, stream?.host?.id]);

  // 送出檢舉
  async function handleReportSubmit(e) {
    e.preventDefault();
    if (!user) {
      setReportMsg("❌ 請先登入後再進行檢舉");
      return;
    }
    if (!reportReason.trim()) return;

    setReporting(true);
    setReportMsg("");
    try {
      await api("/reports", {
        method: "POST",
        body: {
          streamId: id,
          targetUserId: stream.host?.id,
          reason: reportReason.trim(),
        },
      });
      setReportMsg("✅ 檢舉已送出，管理員將會儘快審核");
      setReportReason("");
      setTimeout(() => {
        setShowReportModal(false);
        setReportMsg("");
      }, 1500);
    } catch (err) {
      setReportMsg(`❌ ${err.message || "檢舉送出失敗"}`);
    } finally {
      setReporting(false);
    }
  }

  // 4-18 送出打賞
  async function handleDonateSubmit(e) {
    e.preventDefault();
    if (!user) return;

    setDonating(true);
    setDonateError("");
    try {
      const data = await api(`/streams/${id}/donations`, {
        method: "POST",
        body: {
          amount: donateAmount,
          message: donateMessage.trim(),
        },
      });
      setUser({ ...user, coins: data.coins });
      setDonateMessage("");
      setShowDonatePanel(false);
    } catch (err) {
      setDonateError(err.message || "打賞失敗");
    } finally {
      setDonating(false);
    }
  }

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
          <div
            className="watch-stream-header"
            style={{
              flexDirection: "column",
              alignItems: "stretch",
              gap: "12px",
            }}
          >
            {/* 第一列：直播標題 */}
            <h2
              className="watch-stream-title"
              style={{
                margin: 0,
                wordBreak: "break-word",
              }}
            >
              {!ended && <span className="live-dot"></span>}
              {stream.title}
            </h2>

            {/* 第二列：主播名稱、訂閱、打賞、檢舉 */}
            <div
              className="watch-host-info"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "12px",
                width: "100%",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  flexWrap: "wrap",
                }}
              >
                <span style={{ whiteSpace: "nowrap" }}>
                  主播：
                  <Link
                    to={`/u/${stream.host.username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="watch-host-name host-link"
                  >
                    {stream.host.displayName}
                  </Link>
                </span>

                {/* 6-1-5 訂閱按鈕 */}
                <SubscribeButton streamerId={stream.host.id} />
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  flexWrap: "wrap",
                }}
              >
                {/* 4-18 打賞按鈕與面板 */}
                <div style={{ position: "relative", display: "inline-block" }}>
                  {!user ? (
                    <button
                      type="button"
                      className="btn-donate"
                      style={{ whiteSpace: "nowrap" }}
                      onClick={() => navigate("/login")}
                    >
                      登入後打賞
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-donate"
                      style={{ whiteSpace: "nowrap" }}
                      onClick={() => {
                        setShowDonatePanel((prev) => !prev);
                        setShowReportModal(false);
                        setDonateError("");
                      }}
                    >
                      💰 打賞
                    </button>
                  )}

                  {user && showDonatePanel && (
                    <form className="donate-panel" onSubmit={handleDonateSubmit}>
                      <div className="donate-amounts">
                        {[10, 50, 100, 500].map((amt) => (
                          <button
                            type="button"
                            key={amt}
                            className={`donate-amt-btn ${donateAmount === amt ? "active" : ""}`}
                            onClick={() => setDonateAmount(amt)}
                          >
                            {amt} 幣
                          </button>
                        ))}
                      </div>

                      <input
                        type="text"
                        className="chat-input-field"
                        placeholder="留一句話（50 字內）"
                        value={donateMessage}
                        onChange={(e) => setDonateMessage(e.target.value)}
                        maxLength={50}
                      />

                      {donateError && <p className="donate-error">{donateError}</p>}

                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          type="submit"
                          className="btn-donate-submit"
                          style={{ flex: 1 }}
                          disabled={donating}
                        >
                          {donating ? "送出中..." : `送出 ${donateAmount} 幣`}
                        </button>
                        <button
                          type="button"
                          className="btn-admin-secondary"
                          onClick={() => setShowDonatePanel(false)}
                        >
                          取消
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                <button
                  type="button"
                  className="btn-report-stream"
                  style={{ whiteSpace: "nowrap" }}
                  onClick={() => {
                    setShowReportModal((prev) => !prev);
                    setShowDonatePanel(false);
                    setReportMsg("");
                  }}
                >
                  🚩 檢舉
                </button>
              </div>
            </div>
          </div>

          {/* 展開的檢舉表單 */}
          {showReportModal && (
            <form
              className="report-box"
              style={{ marginBottom: "14px" }}
              onSubmit={handleReportSubmit}
            >
              <input
                className="chat-input-field"
                placeholder="請輸入檢舉理由..."
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                maxLength={200}
                required
              />
              <button type="submit" className="btn-admin-danger" disabled={reporting}>
                {reporting ? "送出中..." : "送出"}
              </button>
              <button
                type="button"
                className="btn-admin-secondary"
                onClick={() => setShowReportModal(false)}
              >
                取消
              </button>
              {reportMsg && <span className="report-feedback">{reportMsg}</span>}
            </form>
          )}

          {/* 影音主舞台區塊 */}
          <div className="stage-wrapper" ref={stageRef}>
            {ended ? (
              <div className="stage-ended-cover">
                <h3>🚫 直播已結束</h3>
                <p>主播已關閉直播間，感謝你的觀看！</p>
              </div>
            ) : connection ? (
              <>
                <LiveKitRoom
                  data-lk-theme="default"
                  serverUrl={connection.livekitUrl}
                  token={connection.token}
                  connect
                  video={false}
                  audio={false}
                >
                  <StageView>
                    <DonationOverlay streamId={id} />
                    <AdOverlay streamId={id} onPlayingChange={setAdPlaying} />
                    <FloatingReactions streamId={id} />
                  </StageView>
                  {!adPlaying && <RoomAudioRenderer />}
                  <StartAudio label="🔊 點這裡開啟聲音" />
                </LiveKitRoom>

                <button
                  type="button"
                  className="btn-stage-fullscreen"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? "退出全螢幕 (ESC)" : "全螢幕觀看"}
                >
                  {isFullscreen ? "✕ 退出全螢幕" : "⛶ 全螢幕"}
                </button>
              </>
            ) : (
              <div className="stage-loading-cover">⚡ 正在連線至直播間…</div>
            )}
          </div>
        </section>

        {/* 右側忠誠點數、投票卡片與聊天室 */}
        <div className="studio-chat-animated">
          {user && loyalty && (
            <div className="loyalty-card">
              <div className="loyalty-text">
                {loyalty.points >= 500 ? (
                  <span>
                    🏅 你的點數：<strong>{loyalty.points}</strong>（已解鎖鐵粉徽章）
                  </span>
                ) : (
                  <span>
                    🏅 你的點數：<strong>{loyalty.points}</strong>，再{" "}
                    <strong>{500 - loyalty.points}</strong> 點解鎖鐵粉徽章
                  </span>
                )}
              </div>
              <div className="loyalty-bar-bg">
                <div
                  className="loyalty-bar-fill"
                  style={{ width: `${Math.min(100, (loyalty.points / 500) * 100)}%` }}
                />
              </div>
            </div>
          )}

          <PollCard streamId={id} />
          <RaffleCard streamId={id} />
          <ChatBox streamId={id} />
        </div>
      </div>
    </div>
  );
}