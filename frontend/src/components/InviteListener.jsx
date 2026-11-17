import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { socket } from "../socket";

export default function InviteListener() {
  const [invite, setInvite] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    socket.on("costream:invited", setInvite);
    return () => socket.off("costream:invited", setInvite);
  }, []);

  if (!invite) return null;

  async function accept() {
    try {
      const data = await api(`/invites/${invite.inviteId}/accept`, { method: "POST" });
      setInvite(null);
      // 帶著後端核發的 guest connection 資訊跳轉到 Studio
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
          <strong>{invite.from.displayName}</strong> 邀請你加入同台直播！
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