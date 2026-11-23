import { Router } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { createConnection, roomService, roomName } from "../lib/livekit.js";
import { requireAuth, optionalAuth } from "../middleware/auth.js";
import { toStreamDTO, findLiveStream, endStream, getStreamDTO, broadcastCostreamers } from "../services/streams.js";
import { io, streamRoom } from "../socket/index.js";
import { toPollDTO, closePoll } from "../services/polls.js";

const router = Router();

// 直播中列表，人多的排前面
router.get("/", async (req, res) => {
  const rows = await prisma.stream.findMany({ where: { status: "LIVE" }, include: { host: true } });
  res.json(rows.map(toStreamDTO).sort((a, b) => b.viewerCount - a.viewerCount));
});

// 回傳登入者正在進行的直播，並重新發一張主播通行證
router.get("/mine", requireAuth, async (req, res) => {
  const stream = await prisma.stream.findFirst({
    where: { hostId: req.user.id, status: "LIVE" },
    include: { host: true },
  });
  if (!stream) return res.json({ stream: null, connection: null });

  const connection = await createConnection({
    streamId: stream.id, identity: `user-${req.user.id}`, name: req.user.displayName, role: "host",
  });
  res.json({ stream: toStreamDTO(stream), connection });
});

/*router.get("/:id", async (req, res) => {
  const s = await prisma.stream.findUnique({ where: { id: Number(req.params.id) }, include: { host: true } });
  if (!s) throw new ApiError(404, "NOT_FOUND", "找不到這場直播");
  res.json(toStreamDTO(s));
});*/

// 開播
router.post("/", requireAuth, async (req, res) => {
  const { title } = z.object({ title: z.string().min(1).max(100) }).parse(req.body);
  const live = await prisma.stream.findFirst({ where: { hostId: req.user.id, status: "LIVE" } });
  if (live) throw new ApiError(409, "ALREADY_LIVE", "你已經在直播中了");

  const stream = await prisma.stream.create({ data: { title, hostId: req.user.id }, include: { host: true } });
  const connection = await createConnection({
    streamId: stream.id, identity: `user-${req.user.id}`, name: req.user.displayName, role: "host",
  });
  res.status(201).json({ stream: toStreamDTO(stream), connection });
});

// 主播邀請別人同台
router.post("/:id/invites", requireAuth, async (req, res) => {
  const { username } = z.object({ username: z.string().min(1) }).parse(req.body);

  // 1. 確認直播存在，而且是自己的
  const stream = await findLiveStream(req.params.id);
  if (stream.hostId !== req.user.id) throw new ApiError(403, "FORBIDDEN", "只有主播可以邀請同台");

  // 2. 找到被邀請的人
  const target = await prisma.user.findUnique({ where: { username } });
  if (!target) throw new ApiError(404, "NOT_FOUND", "找不到這個使用者");
  if (target.id === req.user.id) throw new ApiError(400, "VALIDATION_ERROR", "不能邀請自己");

  // 3. 已經邀請過還沒回覆、或已經在台上，就不重複邀請
  const existing = await prisma.coStreamInvite.findFirst({
    where: { streamId: stream.id, toUserId: target.id, status: { in: ["PENDING", "ACCEPTED"] } },
  });
  /*if (existing) {
    throw new ApiError(409, "ALREADY_INVITED",
      existing.status === "PENDING" ? "已經邀請過了，等對方回覆中" : "對方已經在台上了");
  }*/
 if (existing) {
    if (existing.status === "PENDING") {
      throw new ApiError(409, "ALREADY_INVITED", "已經邀請過了，等對方回覆中");
    }

    // status 是 ACCEPTED：問 LiveKit 對方是不是真的還在房間裡
    let isStillInRoom = false;
    try {
      const participants = await roomService().listParticipants(roomName(stream.id));
      isStillInRoom = participants.some((p) => p.identity === `user-${target.id}`);
    } catch {
      // 房間不存在時代表對方一定不在台上
    }

    if (isStillInRoom) {
      throw new ApiError(409, "ALREADY_INVITED", "對方已經在台上了");
    }

    // 對方已經離開房間了：把舊邀請改成 REMOVED，接著往下發新邀請
    await prisma.coStreamInvite.update({
      where: { id: existing.id },
      data: { status: "REMOVED" },
    });
    await broadcastCostreamers(stream.id);
  }

  // 4. 存一筆邀請
  const invite = await prisma.coStreamInvite.create({
    data: { streamId: stream.id, fromUserId: req.user.id, toUserId: target.id },
  });

  // 5. 即時通知對方（送到他自己的 Socket.io 房間 user:<id>）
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

// 觀眾拿通行證（訪客也可以）
router.post("/:id/viewer-token", optionalAuth, async (req, res) => {
  const stream = await findLiveStream(req.params.id);
  const rand = crypto.randomUUID().slice(0, 8);
  const identity = req.user ? `viewer-${req.user.id}-${rand.slice(0, 4)}` : `guest-${rand}`;
  res.json(await createConnection({
    streamId: stream.id, identity, name: req.user?.displayName ?? "訪客", role: "viewer",
  }));
});

router.post("/:id/donations", requireAuth, async (req, res) => {
  const { amount, message } = z.object({
    amount: z.number().int().min(1).max(10000),
    message: z.string().max(50).default(""),
  }).parse(req.body);
  const stream = await findLiveStream(req.params.id);
  if (stream.hostId === req.user.id) throw new ApiError(400, "VALIDATION_ERROR", "不能打賞自己");

  const { donation, coins } = await prisma.$transaction(async (tx) => {
    // 餘額夠才扣：條件寫在 where 裡，兩個分頁同時按也不會扣成負的
    const r = await tx.user.updateMany({
      where: { id: req.user.id, coins: { gte: amount } }, data: { coins: { decrement: amount } },
    });
    if (r.count === 0) throw new ApiError(400, "INSUFFICIENT_COINS", "虛擬幣不足");
    await tx.user.update({ where: { id: stream.hostId }, data: { coins: { increment: amount } } });
    const donation = await tx.donation.create({
      data: { streamId: stream.id, fromUserId: req.user.id, toUserId: stream.hostId, amount, message },
    });
    const me = await tx.user.findUnique({ where: { id: req.user.id } });
    return { donation, coins: me.coins };
  });

  io.to(streamRoom(stream.id)).emit("donation:new", {
    id: donation.id, streamId: stream.id, amount, message, createdAt: donation.createdAt,
    from: { id: req.user.id, displayName: req.user.displayName },
  });
  res.status(201).json({ donation, coins });
});

// 主播發起投票
router.post("/:id/polls", requireAuth, async (req, res) => {
  const { question, options, durationSec } = z.object({
    question: z.string().min(1).max(100),
    options: z.array(z.string().min(1).max(50)).min(2).max(4),
    durationSec: z.number().int().min(15).max(600),
  }).parse(req.body);

  const stream = await findLiveStream(req.params.id);
  if (stream.hostId !== req.user.id) {
    throw new ApiError(403, "FORBIDDEN", "只有主播可以發起投票");
  }

  // 先把這場直播還開著的舊投票關掉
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

  // 時間到自動關閉
  setTimeout(() => {
    closePoll(poll.id).catch((err) => console.error("自動關閉投票失敗", err));
  }, durationSec * 1000);

  res.status(201).json(dto);
});

// 查目前進行中的投票（觀眾中途進場用）
router.get("/:id/polls/active", optionalAuth, async (req, res) => {
  const streamId = Number(req.params.id);
  const poll = await prisma.poll.findFirst({
    where: { streamId, status: "OPEN", endsAt: { gt: new Date() } },
    orderBy: { id: "desc" },
  });
  if (!poll) return res.json(null);

  res.json(await toPollDTO(poll, req.user?.id));
});

// 主播結束直播
router.post("/:id/end", requireAuth, async (req, res) => {
  const stream = await findLiveStream(req.params.id);
  if (stream.hostId !== req.user.id) throw new ApiError(403, "FORBIDDEN", "只有主播可以結束直播");
  await endStream(stream.id, "HOST_ENDED");
  const s = await prisma.stream.findUnique({ where: { id: stream.id }, include: { host: true } });
  res.json(toStreamDTO(s));
});

router.delete("/:id/costreamers/:userId", requireAuth, async (req, res) => {
  const stream = await findLiveStream(req.params.id);
  const userId = Number(req.params.userId);

  const isHost = stream.hostId === req.user.id;
  const isSelf = userId === req.user.id;
  if (!isHost && !isSelf) throw new ApiError(403, "FORBIDDEN", "只有主播可以移除同台者");

  // 找出這個人在這場直播「已接受」的邀請
  const invite = await prisma.coStreamInvite.findFirst({
    where: { streamId: stream.id, toUserId: userId, status: "ACCEPTED" },
  });
  if (!invite) throw new ApiError(404, "NOT_FOUND", "這個人不在台上");

  // 1. 資料庫：改成 REMOVED，這張邀請就不能再用來上台
  await prisma.coStreamInvite.update({ where: { id: invite.id }, data: { status: "REMOVED" } });

  // 2. LiveKit：把他踢出房間，他的畫面會立刻從觀眾端消失
  try {
    await roomService().removeParticipant(roomName(stream.id), `user-${userId}`);
  } catch {
    // 他可能已經自己關掉分頁、不在房間裡了，那就不用踢
  }

  // 3. 通知直播間的人：同台名單變了
  await broadcastCostreamers(stream.id);

  res.json(await getStreamDTO(stream.id));
});

export default router;