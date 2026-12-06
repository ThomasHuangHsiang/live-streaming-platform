import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { roomService, roomName } from "../lib/livekit.js";
import { io, streamRoom, viewerCount } from "../socket/index.js";

const shortUser = (u) => ({ id: u.id, username: u.username, displayName: u.displayName });

export function toStreamDTO(s) {
  return {
    id: s.id,
    title: s.title,
    status: s.status,
    startedAt: s.startedAt,
    endedAt: s.endedAt,
    viewerCount: viewerCount(s.id),
    host: shortUser(s.host),
    costreamers: [], // filled in by getStreamDTO
  };
}

export async function findLiveStream(id) {
  const stream = await prisma.stream.findUnique({
    where: { id: Number(id) },
    include: { host: true },
  });
  if (!stream || stream.status !== "LIVE") {
    throw new ApiError(404, "NOT_FOUND", "這場直播不存在或已結束");
  }
  return stream;
}

// End a stream: update the database, notify viewers, then close the LiveKit room.
export async function endStream(streamId, reason) {
  const r = await prisma.stream.updateMany({
    where: { id: streamId, status: "LIVE" },
    data: { status: "ENDED", endedAt: new Date() },
  });
  if (r.count === 0) return; // already ended
  io.to(streamRoom(streamId)).emit("stream:ended", { streamId, reason });
  try {
    await roomService().deleteRoom(roomName(streamId));
  } catch {
    // The room may already be gone.
  }
}

// Co-streamers who accepted an invite to this stream
async function findCostreamers(streamId) {
  const invites = await prisma.coStreamInvite.findMany({
    where: { streamId, status: "ACCEPTED" },
    include: { toUser: true },
  });
  return invites.map((i) => shortUser(i.toUser));
}

// Full stream DTO, including co-streamers
export async function getStreamDTO(streamId) {
  const s = await prisma.stream.findUnique({ where: { id: streamId }, include: { host: true } });
  if (!s) return null;
  return { ...toStreamDTO(s), costreamers: await findCostreamers(s.id) };
}

// Tell everyone in the stream that the co-streamer list changed
export async function broadcastCostreamers(streamId) {
  io.to(streamRoom(streamId)).emit("costream:updated", {
    streamId,
    costreamers: await findCostreamers(streamId),
  });
}
