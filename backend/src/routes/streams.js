import { Router } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { createConnection, roomService, roomName } from "../lib/livekit.js";
import { requireAuth, optionalAuth } from "../middleware/auth.js";
import {
  toStreamDTO,
  findLiveStream,
  endStream,
  getStreamDTO,
  broadcastCostreamers,
} from "../services/streams.js";
import { io, streamRoom } from "../socket/index.js";
import { toPollDTO, closePoll } from "../services/polls.js";

const router = Router();

// Live streams, most viewers first
router.get("/", async (req, res) => {
  const rows = await prisma.stream.findMany({ where: { status: "LIVE" }, include: { host: true } });
  res.json(rows.map(toStreamDTO).sort((a, b) => b.viewerCount - a.viewerCount));
});

// The signed-in user's current live stream with a fresh host token, used to resume after a reload
router.get("/mine", requireAuth, async (req, res) => {
  const stream = await prisma.stream.findFirst({
    where: { hostId: req.user.id, status: "LIVE" },
    include: { host: true },
  });
  if (!stream) return res.json({ stream: null, connection: null });

  const connection = await createConnection({
    streamId: stream.id,
    identity: `user-${req.user.id}`,
    name: req.user.displayName,
    role: "host",
  });
  res.json({ stream: toStreamDTO(stream), connection });
});

// Start a stream
router.post("/", requireAuth, async (req, res) => {
  const { title } = z.object({ title: z.string().min(1).max(100) }).parse(req.body);
  const live = await prisma.stream.findFirst({ where: { hostId: req.user.id, status: "LIVE" } });
  if (live) throw new ApiError(409, "ALREADY_LIVE", "你已經在直播中了");

  const stream = await prisma.stream.create({
    data: { title, hostId: req.user.id },
    include: { host: true },
  });
  const connection = await createConnection({
    streamId: stream.id,
    identity: `user-${req.user.id}`,
    name: req.user.displayName,
    role: "host",
  });
  res.status(201).json({ stream: toStreamDTO(stream), connection });
});

// Invite another user to co-stream (host only)
router.post("/:id/invites", requireAuth, async (req, res) => {
  const { username } = z.object({ username: z.string().min(1) }).parse(req.body);

  const stream = await findLiveStream(req.params.id);
  if (stream.hostId !== req.user.id) throw new ApiError(403, "FORBIDDEN", "只有主播可以邀請同台");

  const target = await prisma.user.findUnique({ where: { username } });
  if (!target) throw new ApiError(404, "NOT_FOUND", "找不到這個使用者");
  if (target.id === req.user.id) throw new ApiError(400, "VALIDATION_ERROR", "不能邀請自己");

  // Reject duplicate invites while one is pending or the user is still on stage.
  const existing = await prisma.coStreamInvite.findFirst({
    where: { streamId: stream.id, toUserId: target.id, status: { in: ["PENDING", "ACCEPTED"] } },
  });
  if (existing) {
    if (existing.status === "PENDING") {
      throw new ApiError(409, "ALREADY_INVITED", "已經邀請過了，等對方回覆中");
    }

    // ACCEPTED: ask LiveKit whether the user is actually still in the room.
    let isStillInRoom = false;
    try {
      const participants = await roomService().listParticipants(roomName(stream.id));
      isStillInRoom = participants.some((p) => p.identity === `user-${target.id}`);
    } catch {
      // No room means the user is not on stage.
    }

    if (isStillInRoom) {
      throw new ApiError(409, "ALREADY_INVITED", "對方已經在台上了");
    }

    // The user has left: retire the old invite and send a new one.
    await prisma.coStreamInvite.update({
      where: { id: existing.id },
      data: { status: "REMOVED" },
    });
    await broadcastCostreamers(stream.id);
  }

  const invite = await prisma.coStreamInvite.create({
    data: { streamId: stream.id, fromUserId: req.user.id, toUserId: target.id },
  });

  // Notify the invitee through their personal Socket.io room.
  io.to(`user:${target.id}`).emit("costream:invited", {
    inviteId: invite.id,
    streamId: stream.id,
    from: { id: req.user.id, username: req.user.username, displayName: req.user.displayName },
  });

  res.status(201).json({ id: invite.id, status: invite.status });
});

router.get("/:id", async (req, res) => {
  const dto = await getStreamDTO(Number(req.params.id));
  if (!dto) throw new ApiError(404, "NOT_FOUND", "找不到這場直播");
  res.json(dto);
});

// Subscribe-only LiveKit token for viewers, including guests
router.post("/:id/viewer-token", optionalAuth, async (req, res) => {
  const stream = await findLiveStream(req.params.id);
  const rand = crypto.randomUUID().slice(0, 8);
  const identity = req.user ? `viewer-${req.user.id}-${rand.slice(0, 4)}` : `guest-${rand}`;
  res.json(
    await createConnection({
      streamId: stream.id,
      identity,
      name: req.user?.displayName ?? "訪客",
      role: "viewer",
    }),
  );
});

router.post("/:id/donations", requireAuth, async (req, res) => {
  const { amount, message } = z
    .object({
      amount: z.number().int().min(1).max(10000),
      message: z.string().max(50).default(""),
    })
    .parse(req.body);
  const stream = await findLiveStream(req.params.id);
  if (stream.hostId === req.user.id) throw new ApiError(400, "VALIDATION_ERROR", "不能打賞自己");

  const { donation, coins } = await prisma.$transaction(async (tx) => {
    // The balance check is part of the update, so concurrent requests cannot overdraw.
    const r = await tx.user.updateMany({
      where: { id: req.user.id, coins: { gte: amount } },
      data: { coins: { decrement: amount } },
    });
    if (r.count === 0) throw new ApiError(400, "INSUFFICIENT_COINS", "虛擬幣不足");
    await tx.user.update({ where: { id: stream.hostId }, data: { coins: { increment: amount } } });
    const donation = await tx.donation.create({
      data: {
        streamId: stream.id,
        fromUserId: req.user.id,
        toUserId: stream.hostId,
        amount,
        message,
      },
    });
    const me = await tx.user.findUnique({ where: { id: req.user.id } });
    return { donation, coins: me.coins };
  });

  io.to(streamRoom(stream.id)).emit("donation:new", {
    id: donation.id,
    streamId: stream.id,
    amount,
    message,
    createdAt: donation.createdAt,
    from: { id: req.user.id, displayName: req.user.displayName },
  });
  res.status(201).json({ donation, coins });
});

// Start a poll (host only)
router.post("/:id/polls", requireAuth, async (req, res) => {
  const { question, options, durationSec } = z
    .object({
      question: z.string().min(1).max(100),
      options: z.array(z.string().min(1).max(50)).min(2).max(4),
      durationSec: z.number().int().min(15).max(600),
    })
    .parse(req.body);

  const stream = await findLiveStream(req.params.id);
  if (stream.hostId !== req.user.id) {
    throw new ApiError(403, "FORBIDDEN", "只有主播可以發起投票");
  }

  // Only one poll can be open per stream.
  const oldPolls = await prisma.poll.findMany({
    where: { streamId: stream.id, status: "OPEN" },
  });
  for (const p of oldPolls) await closePoll(p.id);

  const endsAt = new Date(Date.now() + durationSec * 1000);
  const poll = await prisma.poll.create({
    data: { streamId: stream.id, question, options, endsAt },
  });

  const dto = await toPollDTO(poll, req.user.id);
  io.to(streamRoom(stream.id)).emit("poll:started", { ...dto, myVote: null });

  setTimeout(() => {
    closePoll(poll.id).catch((err) => console.error("Failed to close poll:", err));
  }, durationSec * 1000);

  res.status(201).json(dto);
});

// The stream's open poll, for viewers who join late
router.get("/:id/polls/active", optionalAuth, async (req, res) => {
  const streamId = Number(req.params.id);
  const poll = await prisma.poll.findFirst({
    where: { streamId, status: "OPEN", endsAt: { gt: new Date() } },
    orderBy: { id: "desc" },
  });
  if (!poll) return res.json(null);

  res.json(await toPollDTO(poll, req.user?.id));
});

// End a stream (host only)
router.post("/:id/end", requireAuth, async (req, res) => {
  const stream = await findLiveStream(req.params.id);
  if (stream.hostId !== req.user.id) throw new ApiError(403, "FORBIDDEN", "只有主播可以結束直播");
  await endStream(stream.id, "HOST_ENDED");
  const s = await prisma.stream.findUnique({ where: { id: stream.id }, include: { host: true } });
  res.json(toStreamDTO(s));
});

// Remove a co-streamer. The host can remove anyone; a co-streamer can remove themselves.
router.delete("/:id/costreamers/:userId", requireAuth, async (req, res) => {
  const stream = await findLiveStream(req.params.id);
  const userId = Number(req.params.userId);

  const isHost = stream.hostId === req.user.id;
  const isSelf = userId === req.user.id;
  if (!isHost && !isSelf) throw new ApiError(403, "FORBIDDEN", "只有主播可以移除同台者");

  const invite = await prisma.coStreamInvite.findFirst({
    where: { streamId: stream.id, toUserId: userId, status: "ACCEPTED" },
  });
  if (!invite) throw new ApiError(404, "NOT_FOUND", "這個人不在台上");

  await prisma.coStreamInvite.update({ where: { id: invite.id }, data: { status: "REMOVED" } });

  try {
    await roomService().removeParticipant(roomName(stream.id), `user-${userId}`);
  } catch {
    // The user may have already left the room.
  }

  await broadcastCostreamers(stream.id);

  res.json(await getStreamDTO(stream.id));
});

export default router;
