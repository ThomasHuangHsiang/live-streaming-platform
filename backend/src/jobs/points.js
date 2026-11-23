import { prisma } from "../lib/prisma.js";
import { io, streamRoom } from "../socket/index.js";

export function startPointsJob() {
  setInterval(async () => {
    try {
      const lives = await prisma.stream.findMany({
        where: { status: "LIVE" },
        select: { id: true, hostId: true },
      });

      for (const stream of lives) {
        const sockets = await io.in(streamRoom(stream.id)).fetchSockets();

        // 只取已登入觀眾、跳過主播本人、同人多開分頁只算一次
        const viewerIds = new Set();
        for (const s of sockets) {
          const uid = s.data.user?.id;
          if (uid && uid !== stream.hostId) {
            viewerIds.add(uid);
          }
        }

        for (const userId of viewerIds) {
          const row = await prisma.loyaltyPoint.upsert({
            where: { userId_streamerId: { userId, streamerId: stream.hostId } },
            create: { userId, streamerId: stream.hostId, points: 10 },
            update: { points: { increment: 10 } },
          });

          io.to(`user:${userId}`).emit("points:updated", {
            streamerId: stream.hostId,
            points: row.points,
            level: Math.floor(row.points / 100),
          });
        }
      }
    } catch (err) {
      console.error("忠誠點數排程失敗", err);
    }
  }, 60 * 1000);
}