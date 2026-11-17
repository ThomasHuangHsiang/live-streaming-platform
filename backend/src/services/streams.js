import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { roomService, roomName } from "../lib/livekit.js";
import { io, streamRoom, viewerCount } from "../socket/index.js";

const shortUser = (u) => ({ id: u.id, username: u.username, displayName: u.displayName });

export function toStreamDTO(s) {
  return {
    id: s.id, title: s.title, status: s.status, startedAt: s.startedAt, endedAt: s.endedAt,
    viewerCount: viewerCount(s.id),
    host: shortUser(s.host),
    costreamers: [],   // 第 3 週補上
  };
}

export async function findLiveStream(id) {
  const stream = await prisma.stream.findUnique({ where: { id: Number(id) }, include: { host: true } });
  if (!stream || stream.status !== "LIVE") throw new ApiError(404, "NOT_FOUND", "這場直播不存在或已結束");
  return stream;
}

// 結束直播：更新資料庫 → 通知觀眾 → 關掉 LiveKit 房間
export async function endStream(streamId, reason) {
  const r = await prisma.stream.updateMany({
    where: { id: streamId, status: "LIVE" }, data: { status: "ENDED", endedAt: new Date() },
  });
  if (r.count === 0) return;  // 已經結束過了
  io.to(streamRoom(streamId)).emit("stream:ended", { streamId, reason });
  try { await roomService().deleteRoom(roomName(streamId)); } catch { /* 房間可能本來就沒了 */ }
}

// 查出某場直播「已接受邀請」的同台主播
async function findCostreamers(streamId) {
  const invites = await prisma.coStreamInvite.findMany({
    where: { streamId, status: "ACCEPTED" },
    include: { toUser: true },
  });
  return invites.map((i) => shortUser(i.toUser));
}

// 回傳完整的直播資料，costreamers 會填上真的資料
export async function getStreamDTO(streamId) {
  const s = await prisma.stream.findUnique({ where: { id: streamId }, include: { host: true } });
  if (!s) return null;
  return { ...toStreamDTO(s), costreamers: await findCostreamers(s.id) };
}

// 通知直播間裡的所有人：同台名單變了
export async function broadcastCostreamers(streamId) {
  io.to(streamRoom(streamId)).emit("costream:updated", {
    streamId,
    costreamers: await findCostreamers(streamId),
  });
}