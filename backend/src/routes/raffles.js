import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { requireAuth, optionalAuth } from "../middleware/auth.js";
import { io, streamRoom } from "../socket/index.js";
import { findLiveStream } from "../services/streams.js";
import { isSubscribed } from "../lib/subscriptions.js";
import { pickWinner } from "../lib/raffles.js";

const router = Router();
const shortUser = (u) => ({ id: u.id, username: u.username, displayName: u.displayName });

const toRaffleDTO = (r) => ({
  id: r.id,
  streamId: r.streamId,
  prize: r.prize,
  eligibility: r.eligibility,
  keyword: r.keyword,
  subMultiplier: r.subMultiplier,
  status: r.status,
  winner: r.winner ? shortUser(r.winner) : null,
  candidateCount: r.candidateCount,
});

// An open raffle in a stream hosted by the user
async function findMyOpenRaffle(raffleId, userId) {
  const id = Number(raffleId);
  if (!Number.isInteger(id)) throw new ApiError(404, "NOT_FOUND", "找不到這個抽獎");
  const raffle = await prisma.raffle.findUnique({
    where: { id },
    include: { stream: true, winner: true },
  });
  if (!raffle) throw new ApiError(404, "NOT_FOUND", "找不到這個抽獎");
  if (raffle.stream.hostId !== userId) throw new ApiError(403, "FORBIDDEN", "只有主播可以操作抽獎");
  if (raffle.status !== "OPEN") throw new ApiError(409, "RAFFLE_CLOSED", "這個抽獎已經結束了");
  return raffle;
}

// Start a raffle (host only)
router.post("/", requireAuth, async (req, res) => {
  const data = z
    .object({
      streamId: z.number().int(),
      prize: z.string().min(1).max(100),
      eligibility: z.enum(["VIEWERS", "SUBSCRIBERS", "KEYWORD"]),
      keyword: z.string().trim().min(1).max(30).optional(),
      subMultiplier: z.number().int().min(1).max(10).default(1),
    })
    .parse(req.body);

  const stream = await findLiveStream(data.streamId);
  if (stream.hostId !== req.user.id) throw new ApiError(403, "FORBIDDEN", "只有主播可以發起抽獎");
  if (data.eligibility === "KEYWORD" && !data.keyword) {
    throw new ApiError(400, "VALIDATION_ERROR", "關鍵字抽獎要填關鍵字");
  }
  const open = await prisma.raffle.findFirst({ where: { streamId: stream.id, status: "OPEN" } });
  if (open) throw new ApiError(409, "RAFFLE_OPEN", "已經有一個進行中的抽獎，請先開獎或取消");

  const raffle = await prisma.raffle.create({
    data: {
      streamId: stream.id,
      prize: data.prize,
      eligibility: data.eligibility,
      keyword: data.eligibility === "KEYWORD" ? data.keyword : null,
      subMultiplier: data.subMultiplier,
    },
    include: { winner: true },
  });
  const dto = toRaffleDTO(raffle);
  io.to(streamRoom(stream.id)).emit("raffle:started", dto);
  res.status(201).json(dto);
});

// The stream's open raffle, for viewers who join late or a host who reloads the page
router.get("/active", optionalAuth, async (req, res) => {
  const streamId = Number(req.query.streamId);
  const raffle = await prisma.raffle.findFirst({
    where: { streamId, status: "OPEN" },
    include: { winner: true },
  });
  if (!raffle) return res.json(null);

  let joined = false;
  if (req.user && raffle.eligibility === "KEYWORD") {
    const entry = await prisma.raffleEntry.findUnique({
      where: { raffleId_userId: { raffleId: raffle.id, userId: req.user.id } },
    });
    joined = !!entry;
  }
  res.json({ ...toRaffleDTO(raffle), joined });
});

// Draw the winner
router.post("/:id/draw", requireAuth, async (req, res) => {
  const raffle = await findMyOpenRaffle(req.params.id, req.user.id);
  const hostId = raffle.stream.hostId;

  // 1. Collect candidates
  let userIds;
  if (raffle.eligibility === "KEYWORD") {
    const entries = await prisma.raffleEntry.findMany({ where: { raffleId: raffle.id } });
    userIds = entries.map((e) => e.userId);
  } else {
    // Signed-in users currently in the stream, counted once each
    const sockets = await io.in(streamRoom(raffle.streamId)).fetchSockets();
    userIds = [...new Set(sockets.map((s) => s.data.user?.id).filter(Boolean))];
  }
  userIds = userIds.filter((id) => id !== hostId);

  // 2. Weight: subscribers get the multiplier, everyone else 1
  const candidates = [];
  for (const userId of userIds) {
    const sub = await isSubscribed(userId, hostId);
    if (raffle.eligibility === "SUBSCRIBERS" && !sub) continue;
    candidates.push({ userId, weight: sub ? raffle.subMultiplier : 1 });
  }
  if (candidates.length === 0) {
    throw new ApiError(400, "NO_CANDIDATES", "還沒有符合資格的觀眾，等更多人參加再開獎");
  }

  // 3. Draw, save and broadcast
  const winner = pickWinner(candidates);
  const updated = await prisma.raffle.update({
    where: { id: raffle.id },
    data: {
      status: "DRAWN",
      winnerId: winner.userId,
      candidateCount: candidates.length,
      drawnAt: new Date(),
    },
    include: { winner: true },
  });
  const dto = toRaffleDTO(updated);
  io.to(streamRoom(raffle.streamId)).emit("raffle:result", dto);
  res.json(dto);
});

router.post("/:id/cancel", requireAuth, async (req, res) => {
  const raffle = await findMyOpenRaffle(req.params.id, req.user.id);
  const updated = await prisma.raffle.update({
    where: { id: raffle.id },
    data: { status: "CANCELLED" },
    include: { winner: true },
  });
  const dto = toRaffleDTO(updated);
  io.to(streamRoom(raffle.streamId)).emit("raffle:cancelled", dto);
  res.json(dto);
});

export default router;
