import { prisma } from "../lib/prisma.js";
import { io, streamRoom } from "../socket/index.js";

const POINTS_PER_MINUTE = 10;
const POINTS_PER_LEVEL = 100;

// Every minute, award loyalty points to each signed-in viewer of every live stream.
export function startPointsJob() {
  setInterval(async () => {
    try {
      const lives = await prisma.stream.findMany({
        where: { status: "LIVE" },
        select: { id: true, hostId: true },
      });

      for (const stream of lives) {
        const sockets = await io.in(streamRoom(stream.id)).fetchSockets();

        // Count each signed-in viewer once (even with several tabs open) and skip the host.
        const viewerIds = new Set();
        for (const s of sockets) {
          const uid = s.data.user?.id;
          if (uid && uid !== stream.hostId) viewerIds.add(uid);
        }

        for (const userId of viewerIds) {
          const row = await prisma.loyaltyPoint.upsert({
            where: { userId_streamerId: { userId, streamerId: stream.hostId } },
            create: { userId, streamerId: stream.hostId, points: POINTS_PER_MINUTE },
            update: { points: { increment: POINTS_PER_MINUTE } },
          });

          io.to(`user:${userId}`).emit("points:updated", {
            streamerId: stream.hostId,
            points: row.points,
            level: Math.floor(row.points / POINTS_PER_LEVEL),
          });
        }
      }
    } catch (err) {
      console.error("Loyalty points job failed:", err);
    }
  }, 60 * 1000);
}
