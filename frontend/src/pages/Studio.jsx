import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  LiveKitRoom,
  ControlBar,
  RoomAudioRenderer,
  TrackToggle,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { api } from "../api";
import { socket } from "../socket";
import { useAuth } from "../auth/AuthContext";
import StageView from "../components/StageView";
import ChatBox from "../components/ChatBox";
import DonationOverlay from "../components/DonationOverlay";
import FloatingReactions from "../components/FloatingReactions";
import PollCard from "../components/PollCard";
import RafflePanel from "../components/RafflePanel";
import AdBreakPanel from "../components/AdBreakPanel";

export default function Studio() {
  const { user, setUser, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  // 檢查是否為接受邀請進來的同台主播
  const guestData = location.state?.guest || null;

  const [title, setTitle] = useState("");
  const [live, setLive] = useState(guestData);
  const [checking, setChecking] = useState(true);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState("");

  // 同台主播管理狀態（僅原主播使用）
  const [inviteUsername, setInviteUsername] = useState("");
  const [inviteMsg, setInviteMsg] = useState("");
  const [costreamers, setCostreamers] = useState(guestData?.stream?.costreamers || []);

  // 4-20 發起投票表單狀態（僅原主播使用）
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [pollDuration, setPollDuration] = useState(60);
  const [pollMsg, setPollMsg] = useState("");
  const [creatingPoll, setCreatingPoll] = useState(false);

  const isGuest = Boolean(guestData);
  const streamId = live?.stream?.id;

  // 進到開播頁時，先問後端：我是不是已經在直播？
  useEffect(() => {
    if (!user) return;
    if (guestData) {
      setChecking(false);
      return;
    }

    let cancelled = false;
    api("/streams/mine")
      .then((data) => {
        if (!cancelled && data?.stream) {
          setLive(data);
          setCostreamers(data.stream.costreamers || []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, guestData]);

  // 若使用者原本就在 /studio 頁面才按下接受邀請，同步更新連線資料
  useEffect(() => {
    if (guestData) {
      setLive(guestData);
      setCostreamers(guestData.stream?.costreamers || []);
      setEnded(false);
      setError("");
    }
  }, [guestData]);

  // 監聽同台主播列表更新、打賞入帳與直播結束事件
  useEffect(() => {
    if (!streamId) return;

    const onCostreamUpdated = (data) => {
      if (!data.streamId || data.streamId === streamId) {
        setCostreamers(data.costreamers || []);
      }
    };

    const onDonationNew = (data) => {
      if ((!data?.streamId || Number(data.streamId) === Number(streamId)) && !isGuest) {
        api("/me")
          .then((res) => {
            const updated = res?.user || res;
            if (updated && typeof updated.coins === "number") {
              setUser((prev) => (prev ? { ...prev, ...updated } : updated));
            }
          })
          .catch(() => {});
      }
    };

    const onStreamEnded = (data) => {
      if (data.streamId === streamId && isGuest) {
        alert("主播已結束這場直播");
        navigate("/");
      }
    };

    socket.on("costream:updated", onCostreamUpdated);
    socket.on("donation:new", onDonationNew);
    socket.on("stream:ended", onStreamEnded);

    return () => {
      socket.off("costream:updated", onCostreamUpdated);
      socket.off("donation:new", onDonationNew);
      socket.off("stream:ended", onStreamEnded);
    };
  }, [streamId, isGuest, navigate, setUser]);

  // 直播中關閉分頁或重新整理時，跳出瀏覽器確認視窗
  useEffect(() => {
    if (!live) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [live]);

  if (loading) return <div className="profile-loading">載入中…</div>;
  if (!user) return <Navigate to="/login" />;
  if (checking) return <div className="profile-loading">載入中…</div>;

  // 原主播開播
  async function start() {
    setError("");
    try {
      const res = await api("/streams", { method: "POST", body: { title } });
      setLive(res);
      setCostreamers(res.stream?.costreamers || []);
    } catch (err) {
      setError(err.message);
    }
  }

  // 原主播結束整場直播
  async function stop() {
    await api(`/streams/${live.stream.id}/end`, { method: "POST" }).catch(() => {});
    setLive(null);
    setEnded(true);
  }

  // 同台主播離開房間（通知後端移除同台狀態並更新邀請紀錄）
  async function leaveCostream() {
    if (streamId && user?.id) {
      await api(`/streams/${streamId}/costreamers/${user.id}`, {
        method: "DELETE",
      }).catch(() => {});
    }
    navigate("/");
  }

  // 發送同台邀請
  async function handleInvite(e) {
    e.preventDefault();
    if (!inviteUsername.trim()) return;
    setInviteMsg("");
    try {
      await api(`/streams/${streamId}/invites`, {
        method: "POST",
        body: { username: inviteUsername.trim() },
      });
      setInviteMsg(`✅ 已發送邀請給 ${inviteUsername}`);
      setInviteUsername("");
    } catch (err) {
      setInviteMsg(`❌ ${err.message}`);
    }
  }

  // 移除同台主播
  async function handleRemoveCostreamer(targetUserId) {
    try {
      await api(`/streams/${streamId}/costreamers/${targetUserId}`, {
        method: "DELETE",
      });
    } catch (err) {
      setError(err.message);
    }
  }

  // 4-20 新增／刪除／修改投票選項
  function addPollOption() {
    if (pollOptions.length < 4) setPollOptions([...pollOptions, ""]);
  }

  function removePollOption(index) {
    if (pollOptions.length > 2) {
      setPollOptions(pollOptions.filter((_, idx) => idx !== index));
    }
  }

  function updatePollOption(index, value) {
    setPollOptions(pollOptions.map((opt, idx) => (idx === index ? value : opt)));
  }

  // 4-20 送出建立投票
  async function handleCreatePoll(e) {
    e.preventDefault();
    const cleanQuestion = pollQuestion.trim();
    const cleanOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!cleanQuestion || cleanOptions.length < 2) {
      setPollMsg("❌ 請輸入題目與至少 2 個選項");
      return;
    }

    setCreatingPoll(true);
    setPollMsg("");
    try {
      await api(`/streams/${streamId}/polls`, {
        method: "POST",
        body: {
          question: cleanQuestion,
          options: cleanOptions,
          durationSec: pollDuration,
        },
      });
      setPollQuestion("");
      setPollOptions(["", ""]);
      setPollMsg("✅ 投票已發起！");
    } catch (err) {
      setPollMsg(`❌ ${err.message || "發起投票失敗"}`);
    } finally {
      setCreatingPoll(false);
    }
  }

  // 尚未開播介面（僅非受邀者會看到）
  if (!live) {
    return (
      <div className="studio-container studio-setup-wrapper">
        <div className="studio-setup-card">
          <h1 className="studio-setup-title">🎥 開播工作室</h1>
          <p className="studio-setup-subtitle">設定直播標題並準備向全世界播送你的精采內容</p>

          {ended && <div className="ended-banner">🎉 直播已成功結束，辛苦了！</div>}

          <form
            className="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim()) start();
            }}
          >
            <div className="form-group">
              <label>直播標題</label>
              <input
                placeholder="例如：🎮 英雄聯盟高分段實況中！"
                value={title}
                maxLength={100}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            {error && <p className="error-message">{error}</p>}

            <button type="submit" className="btn-submit" disabled={!title.trim()}>
              開始直播
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 開播中 / 同台直播中介面
  const { stream, connection } = live;
  return (
    <div className="studio-container">
      <div className="watch-layout">
        <section>
          {/* 直播頂部資訊與控制欄 */}
          <div className="studio-live-header">
            <h2 className="studio-live-title">
              <span className="live-dot"></span>
              {stream.title}
              {isGuest && <span className="costream-badge">同台嘉賓</span>}
            </h2>

            {isGuest ? (
              <button className="btn-leave-costream" onClick={leaveCostream}>
                🚪 離開同台
              </button>
            ) : (
              <button className="btn-end-stream" onClick={stop}>
                ⏹️ 結束直播
              </button>
            )}
          </div>

          {/* LiveKit 主舞台區塊 */}
          <div className="stage-wrapper">
            <LiveKitRoom
              data-lk-theme="default"
              serverUrl={connection.livekitUrl}
              token={connection.token}
              connect
              video
              audio
              onDisconnected={() => {
                if (isGuest) navigate("/");
                else setError("與直播伺服器斷線了");
              }}
            >
              <StageView>
                <DonationOverlay streamId={Number(stream.id)} />
                <FloatingReactions streamId={Number(stream.id)} />
              </StageView>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  flexWrap: "wrap",
                }}
              >
                <ControlBar
                  controls={{ camera: true, microphone: true, screenShare: false, leave: false }}
                />
                <TrackToggle
                  className="lk-button"
                  source={Track.Source.ScreenShare}
                  captureOptions={{ audio: true }}
                >
                  🖥️ 分享畫面與系統音訊
                </TrackToggle>
              </div>
              <RoomAudioRenderer />
            </LiveKitRoom>
          </div>

          {error && <p className="error-message">{error}</p>}

          {/* 原主播專屬：發起投票表單 */}
          {!isGuest && (
            <div className="costream-panel">
              <h3 className="costream-panel-title">📊 發起即時投票</h3>
              <form className="poll-create-form" onSubmit={handleCreatePoll}>
                <input
                  className="chat-input-field"
                  placeholder="輸入投票題目（例如：下一場玩什麼？）"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  maxLength={100}
                  required
                />

                <div className="poll-create-options">
                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="poll-option-input-row">
                      <input
                        className="chat-input-field"
                        placeholder={`選項 ${idx + 1}`}
                        value={opt}
                        onChange={(e) => updatePollOption(idx, e.target.value)}
                        maxLength={50}
                        required
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          className="btn-poll-opt-remove"
                          onClick={() => removePollOption(idx)}
                          title="刪除選項"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="poll-create-footer">
                  {pollOptions.length < 4 && (
                    <button
                      type="button"
                      className="btn-admin-secondary"
                      onClick={addPollOption}
                    >
                      + 新增選項
                    </button>
                  )}

                  <div className="poll-duration-group">
                    <span>時間：</span>
                    {[30, 60, 120].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        className={`donate-amt-btn ${pollDuration === sec ? "active" : ""}`}
                        onClick={() => setPollDuration(sec)}
                      >
                        {sec} 秒
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    className="chat-btn-send"
                    disabled={creatingPoll || !pollQuestion.trim()}
                  >
                    {creatingPoll ? "發起中..." : "發起投票"}
                  </button>
                </div>
              </form>
              {pollMsg && <p className="invite-feedback">{pollMsg}</p>}
            </div>
          )}

          {/* 原主播專屬：邀請同台與同台名單管理面板 */}
          {!isGuest && (
            <div className="costream-panel">
              <h3 className="costream-panel-title">🤝 同台直播管理</h3>
              <form className="costream-invite-form" onSubmit={handleInvite}>
                <input
                  className="chat-input-field"
                  placeholder="輸入對方帳號 (username) 邀請同台..."
                  value={inviteUsername}
                  onChange={(e) => setInviteUsername(e.target.value)}
                />
                <button type="submit" className="chat-btn-send" disabled={!inviteUsername.trim()}>
                  發送邀請
                </button>
              </form>
              {inviteMsg && <p className="invite-feedback">{inviteMsg}</p>}

              <div className="costream-list-wrapper">
                <h4>目前同台主播（{costreamers.length} 人）</h4>
                {costreamers.length === 0 ? (
                  <p className="muted-text">目前沒有其他同台主播</p>
                ) : (
                  <ul className="costream-list">
                    {costreamers.map((c) => (
                      <li key={c.id} className="costream-item">
                        <span>
                          🎙️ <strong>{c.displayName}</strong> (@{c.username})
                        </span>
                        <button
                          type="button"
                          className="btn-remove-costreamer"
                          onClick={() => handleRemoveCostreamer(c.id)}
                        >
                          移除
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
          {/* 6-3 抽獎（原主播專屬） */}
          {!isGuest && <RafflePanel streamId={Number(stream.id)} />}
          {!isGuest && <AdBreakPanel streamId={Number(stream.id)} />}
        </section>

        {/* 右側投票卡片與聊天室 */}
        <div className="studio-chat-animated">
          <PollCard streamId={Number(stream.id)} isHost={!isGuest} />
          <ChatBox streamId={Number(stream.id)} />
        </div>
      </div>
    </div>
  );
}