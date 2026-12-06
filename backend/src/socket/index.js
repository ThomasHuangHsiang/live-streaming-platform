import { Server } from "socket.io";
import { prisma } from "../lib/prisma.js";
import { getUserFromToken, isBanned } from "../middleware/auth.js";
import { isSubscribed } from "../lib/subscriptions.js";
import { joinRaffleByKeyword } from "../lib/raffles.js";

export let io;
export const streamRoom = (id) => `stream:${id}`;
export const viewerCount = (id) => io?.sockets.adapter.rooms.get(streamRoom(id))?.size ?? 0;

const ALLOWED_REACTIONS = new Set(["❤️", "👏", "🔥", "🎉"]);

export function toChatDTO(m, { badges = [], nameColor = null } = {}) {
  return {
    id: m.id,
    streamId: m.streamId,
    text: m.text,
    createdAt: m.createdAt,
    user: { id: m.user.id, displayName: m.user.displayName, badges, nameColor },
  };
}

// Chat badges and name color of a user in a stream, based on activity, tips,
// loyalty points and subscription to the host.
async function getChatRewards(userId, stream) {
  const [msgCount, donationAgg, loyalty, subscribed] = await Promise.all([
    prisma.chatMessage.count({
      where: { streamId: stream.id, userId },
    }),
    prisma.donation.aggregate({
      where: { fromUserId: userId, toUserId: stream.hostId },
      _sum: { amount: true },
    }),
    prisma.loyaltyPoint.findUnique({
      where: { userId_streamerId: { userId, streamerId: stream.hostId } },
    }),
    isSubscribed(userId, stream.hostId),
  ]);

  const points = loyalty?.points ?? 0;
  const donated = donationAgg._sum.amount ?? 0;

  const badges = [];
  if (msgCount >= 10) badges.push("ACTIVE");
  if (donated >= 100) badges.push("SUPPORTER");
  if (points >= 500) badges.push("LOYAL");
  if (subscribed) badges.push("SUBSCRIBER");

  const nameColor = points >= 100 ? "#e67e22" : null;
  return { badges, nameColor };
}

function broadcastViewers(streamId) {
  io.to(streamRoom(streamId)).emit("room:viewers", { streamId, count: viewerCount(streamId) });
}

// Wrap event handlers so an unhandled error is reported to the client instead of crashing the process.
const safe =
  (socket, fn) =>
  async (...args) => {
    try {
      await fn(...args);
    } catch (err) {
      console.error(err);
      socket.emit("error", { code: "SERVER_ERROR", message: "伺服器發生錯誤" });
    }
  };

export function initSocket(server) {
  io = new Server(server, { cors: { origin: "*" } });

  // Authenticate on connect; connections without a token are guests.
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    socket.data.user = token ? await getUserFromToken(token) : null;
    next();
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;
    if (user) socket.join(`user:${user.id}`);

    socket.on(
      "room:join",
      safe(socket, async ({ streamId }) => {
        streamId = Number(streamId);
        socket.join(streamRoom(streamId));
        const [stream, rows] = await Promise.all([
          prisma.stream.findUnique({ where: { id: streamId } }),
          prisma.chatMessage.findMany({
            where: { streamId },
            orderBy: { id: "desc" },
            take: 50,
            include: { user: true },
          }),
        ]);

        // Compute rewards once per distinct author in the chat history.
        const rewardsMap = new Map();
        if (stream) {
          const userIds = [...new Set(rows.map((m) => m.userId))];
          const entries = await Promise.all(
            userIds.map(async (uid) => [uid, await getChatRewards(uid, stream)]),
          );
          for (const [uid, rewards] of entries) {
            rewardsMap.set(uid, rewards);
          }
        }

        socket.emit("chat:history", {
          streamId,
          messages: rows.reverse().map((m) => toChatDTO(m, rewardsMap.get(m.userId))),
        });
        broadcastViewers(streamId);
      }),
    );

    socket.on(
      "room:leave",
      safe(socket, async ({ streamId }) => {
        socket.leave(streamRoom(Number(streamId)));
        broadcastViewers(Number(streamId));
      }),
    );

    socket.on(
      "chat:send",
      safe(socket, async ({ streamId, text }) => {
        if (!user) {
          return socket.emit("error", { code: "UNAUTHORIZED", message: "請先登入才能聊天" });
        }
        // Re-read the user so a ban issued after connecting takes effect immediately.
        const fresh = await prisma.user.findUnique({ where: { id: user.id } });
        if (isBanned(fresh)) {
          return socket.emit("error", { code: "BANNED", message: "帳號已被停權" });
        }

        text = String(text ?? "").trim();
        if (!text || text.length > 200) {
          return socket.emit("error", { code: "VALIDATION_ERROR", message: "訊息要 1–200 字" });
        }

        const now = Date.now();
        if (now - (socket.data.lastChatAt ?? 0) < 1000) {
          return socket.emit("error", { code: "TOO_FAST", message: "發言太快了，等一秒" });
        }
        socket.data.lastChatAt = now;

        const stream = await prisma.stream.findUnique({ where: { id: Number(streamId) } });
        if (!stream || stream.status !== "LIVE") return;
        const msg = await prisma.chatMessage.create({
          data: { streamId: stream.id, userId: user.id, text },
          include: { user: true },
        });
        const rewards = await getChatRewards(user.id, stream);
        io.to(streamRoom(stream.id)).emit("chat:message", toChatDTO(msg, rewards));
        const raffleId = await joinRaffleByKeyword(stream.id, stream.hostId, user.id, text);
        if (raffleId) socket.emit("raffle:entered", { raffleId });
      }),
    );

    // Floating reactions are broadcast to the room and not stored.
    socket.on(
      "reaction:send",
      safe(socket, async ({ streamId, emoji }) => {
        const sid = Number(streamId);
        if (!Number.isInteger(sid) || sid <= 0) return;
        if (!ALLOWED_REACTIONS.has(emoji)) return;

        const now = Date.now();
        if (now - (socket.data.lastReactionAt ?? 0) < 80) return;
        socket.data.lastReactionAt = now;

        io.to(streamRoom(sid)).emit("reaction:new", {
          id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
          streamId: sid,
          emoji,
        });
      }),
    );

    // Update viewer counts after the socket has actually left its rooms.
    socket.on("disconnecting", () => {
      for (const room of socket.rooms) {
        if (room.startsWith("stream:")) {
          setTimeout(() => broadcastViewers(Number(room.slice("stream:".length))), 0);
        }
      }
    });
  });
}
