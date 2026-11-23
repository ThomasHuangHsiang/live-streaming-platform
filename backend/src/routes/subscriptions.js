import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { requireAuth, optionalAuth } from "../middleware/auth.js";
import { io, streamRoom } from "../socket/index.js";
import { SUB_PRICE, SUB_DAYS, STREAMER_SHARE } from "../lib/subscriptions.js";

const router = Router();
const DAY = 24 * 60 * 60 * 1000;
const shortUser = (u) => ({ id: u.id, username: u.username, displayName: u.displayName });

// 我訂閱了誰（只列還沒到期的）
router.get("/", requireAuth, async (req, res) => {
  const rows = await prisma.subscription.findMany({
    where: { userId: req.user.id, expiresAt: { gt: new Date() } },
    include: { streamer: true },
    orderBy: { expiresAt: "asc" },
  });
  res.json(rows.map((s) => ({ streamer: shortUser(s.streamer), expiresAt: s.expiresAt })));
});

// 主播設定「訂閱者福利」說明
router.patch("/perks", requireAuth, async (req, res) => {
  const { perks } = z.object({ perks: z.string().max(200) }).parse(req.body);
  await prisma.user.update({ where: { id: req.user.id }, data: { subPerks: perks } });
  res.json({ perks });
});

// 某位主播的訂閱資訊；有登入就附上「我的訂閱」
router.get("/:streamerId", optionalAuth, async (req, res) => {
  const streamerId = Number(req.params.streamerId);
  const streamer = await prisma.user.findUnique({ where: { id: streamerId } });
  if (!streamer) throw new ApiError(404, "NOT_FOUND", "找不到這位主播");

  const subscriberCount = await prisma.subscription.count({
    where: { streamerId, expiresAt: { gt: new Date() } },
  });
  let mine = null;
  if (req.user) {
    const sub = await prisma.subscription.findUnique({
      where: { userId_streamerId: { userId: req.user.id, streamerId } },
    });
    if (sub && sub.expiresAt > new Date()) mine = { expiresAt: sub.expiresAt };
  }
  res.json({ price: SUB_PRICE, days: SUB_DAYS, perks: streamer.subPerks, subscriberCount, mine });
});

// 訂閱或續訂
router.post("/:streamerId", requireAuth, async (req, res) => {
  const streamerId = Number(req.params.streamerId);
  if (streamerId === req.user.id) throw new ApiError(400, "VALIDATION_ERROR", "不能訂閱自己");
  const streamer = await prisma.user.findUnique({ where: { id: streamerId } });
  if (!streamer) throw new ApiError(404, "NOT_FOUND", "找不到這位主播");

  const { subscription, coins } = await prisma.$transaction(async (tx) => {
    // 餘額夠才扣（寫法跟 3-14 打賞一樣）
    const r = await tx.user.updateMany({
      where: { id: req.user.id, coins: { gte: SUB_PRICE } },
      data: { coins: { decrement: SUB_PRICE } },
    });
    if (r.count === 0) throw new ApiError(400, "INSUFFICIENT_COINS", `虛擬幣不足，訂閱需要 ${SUB_PRICE} 幣`);

    await tx.user.update({
      where: { id: streamerId },
      data: { coins: { increment: Math.floor(SUB_PRICE * STREAMER_SHARE) } },
    });

    // 還沒到期：從原本的到期日往後加；第一次或已過期：從現在開始算
    const old = await tx.subscription.findUnique({
      where: { userId_streamerId: { userId: req.user.id, streamerId } },
    });
    const base = old && old.expiresAt > new Date() ? old.expiresAt : new Date();
    const expiresAt = new Date(base.getTime() + SUB_DAYS * DAY);

    const subscription = await tx.subscription.upsert({
      where: { userId_streamerId: { userId: req.user.id, streamerId } },
      create: { userId: req.user.id, streamerId, expiresAt },
      update: { expiresAt },
    });
    const me = await tx.user.findUnique({ where: { id: req.user.id } });
    return { subscription, coins: me.coins };
  });

  // 主播正在直播的話，通知直播間（前端之後可以拿來顯示「xxx 訂閱了！」）
  const live = await prisma.stream.findFirst({ where: { hostId: streamerId, status: "LIVE" } });
  if (live) {
    io.to(streamRoom(live.id)).emit("subscription:new", {
      streamId: live.id, from: { id: req.user.id, displayName: req.user.displayName },
    });
  }

  res.status(201).json({ expiresAt: subscription.expiresAt, coins });
});

export default router;