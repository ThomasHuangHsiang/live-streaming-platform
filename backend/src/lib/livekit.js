import { AccessToken, RoomServiceClient, WebhookReceiver } from "livekit-server-sdk";

export const roomName = (streamId) => `stream-${streamId}`;

// role: "host" | "costreamer" | "viewer"，規則見 1-6
export async function createConnection({ streamId, identity, name, role }) {
  const at = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
    identity,
    name,
    metadata: JSON.stringify({ role }),
    ttl: "4h",
  });
  const canPublish = role === "host" || role === "costreamer";
  at.addGrant({ room: roomName(streamId), roomJoin: true, canPublish, canSubscribe: true, canPublishData: canPublish });
  return {
    livekitUrl: process.env.LIVEKIT_URL,
    token: await at.toJwt(),
    roomName: roomName(streamId),
    identity,
  };
}

// 用來關房間、踢人
export const roomService = () =>
  new RoomServiceClient(process.env.LIVEKIT_API_URL, process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET);

// 用來驗證 LiveKit 送來的 webhook
export const webhookReceiver = () =>
  new WebhookReceiver(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET);