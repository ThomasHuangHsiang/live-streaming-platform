import { prisma } from "../lib/prisma.js";
import { roomService, roomName } from "../lib/livekit.js";
import { endStream } from "../services/streams.js";

export function startCleanupJob() {
  setInterval(async () => {
    try {
      const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000);
      const lives = await prisma.stream.findMany({ where: { status: "LIVE", startedAt: { lt: twoMinAgo } } });
      if (lives.length === 0) return;
      const rooms = await roomService().listRooms();
      const alive = new Set(rooms.map((r) => r.name));
      for (const s of lives) {
        if (!alive.has(roomName(s.id))) await endStream(s.id, "ROOM_CLOSED");
      }
    } catch (err) {
      console.error("cleanup 失敗", err);
    }
  }, 60 * 1000);
}