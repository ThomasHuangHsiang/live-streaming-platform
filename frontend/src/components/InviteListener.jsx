import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { socket } from "../socket";

export default function InviteListener() {
  const [invite, setInvite] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    console.log("【InviteListener 掛載】Socket 目前連線狀態:", socket.connected, "ID:", socket.id);

    const onInvited = (data) => {
      console.log("【成功收到邀請資料】", data);
      setInvite(data);
    };

    const onAny = (event, ...args) => {
      console.log("【收到任何 Socket 事件】事件名稱:", event, "內容:", args);
    };

    socket.on("costream:invited", onInvited);
    socket.onAny(onAny);

    return () => {
      socket.off("costream:invited", onInvited);
      socket.offAny(onAny);
    };
  }, []);

  if (!invite) return null;

  async function accept() {
    try {
      const data = await api(`/invites/${invite.inviteId}/accept`, { method: "POST" });
      setInvite(null);
      navigate("/studio", { state: { guest: data } });
    } catch (err) {
      alert(err.message || "接受邀請失敗");
      setInvite(null);
    }
  }

  async function decline() {
    await api(`/invites/${invite.inviteId}/decline`, { method: "POST" }).catch(() => {});
    setInvite(null);
  }

  return (
    <div className="invite-toast">
      <div className="invite-toast-content">
        <span className="invite-icon">🎙️</span>
        <p>
          <strong>{invite.from?.displayName || invite.from?.username}</strong> 邀請你加入同台直播！
        </p>
      </div>
      <div className="invite-toast-actions">
        <button className="btn-accept-invite" onClick={accept}>
          接受同台
        </button>
        <button className="btn-decline-invite" onClick={decline}>
          拒絕
        </button>
      </div>
    </div>
  );
}