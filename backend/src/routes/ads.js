import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { requireAuth, optionalAuth } from "../middleware/auth.js";
import { io, streamRoom } from "../socket/index.js";
import { findLiveStream } from "../services/streams.js";
import { isSubscribed } from "../lib/subscriptions.js";
import { pickAd, toAdDTO, AD_COOLDOWN_SEC, STREAMER_REWARD } from "../lib/ads.js";

const router = Router();
const lastBreakAt = new Map();   // 直播編號 → 上次插播的時間（伺服器重開會清空，沒關係）

// 這個人要不要看這位主播的廣告
async function needsAd(userId, hostId) {
  if (userId === hostId) return false;              // 主播本人
  return !(await isSubscribed(userId, hostId));     // 訂閱者免廣告；訪客 userId 是 null，一定要看
}

// 開場廣告：觀眾進入直播間時呼叫
router.post("/preroll", optionalAuth, async (req, res) => {
  const { streamId } = z.object({ streamId: z.number().int() }).parse(req.body);
  const stream = await findLiveStream(streamId);
  const userId = req.user?.id ?? null;

  if (!(await needsAd(userId, stream.hostId))) return res.json({ ad: null });
  const ad = await pickAd();
  if (!ad) return res.json({ ad: null });          // 還沒有上架的廣告

  const impression = await prisma.adImpression.create({
    data: { adId: ad.id, kind: "PLATFORM", streamId, userId },
  });
  res.json({ ad: toAdDTO(ad), impressionId: impression.id });
});

// 主播插播廣告
router.post("/break", requireAuth, async (req, res) => {
  const { streamId } = z.object({ streamId: z.number().int() }).parse(req.body);
  const stream = await findLiveStream(streamId);
  if (stream.hostId !== req.user.id) throw new ApiError(403, "FORBIDDEN", "只有主播可以插播廣告");

  const last = lastBreakAt.get(streamId) ?? 0;
  const waitSec = Math.ceil((last + AD_COOLDOWN_SEC * 1000 - Date.now()) / 1000);
  if (waitSec > 0) throw new ApiError(429, "AD_COOLDOWN", `廣告太頻繁了，請再等 ${waitSec} 秒`);

  const ad = await pickAd();
  if (!ad) throw new ApiError(400, "NO_ADS", "平台目前沒有上架的廣告");
  lastBreakAt.set(streamId, Date.now());

  // 只送給「該看廣告」的連線，每個人一筆紀錄
  const sockets = await io.in(streamRoom(streamId)).fetchSockets();
  let sent = 0;
  for (const s of sockets) {
    const userId = s.data.user?.id ?? null;
    if (!(await needsAd(userId, stream.hostId))) continue;
    const impression = await prisma.adImpression.create({
      data: { adId: ad.id, kind: "STREAMER", streamId, userId },
    });
    s.emit("ad:start", { ad: toAdDTO(ad), impressionId: impression.id });
    sent++;
  }
  res.json({ sent, cooldownSec: AD_COOLDOWN_SEC });
});

// 觀眾回報看完了
router.post("/impressions/:id/complete", optionalAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw new ApiError(404, "NOT_FOUND", "找不到這則廣告紀錄");
  const imp = await prisma.adImpression.findUnique({ where: { id }, include: { stream: true, ad: true } });
  if (!imp) throw new ApiError(404, "NOT_FOUND", "找不到這則廣告紀錄");
  if (imp.userId !== (req.user?.id ?? null)) throw new ApiError(403, "FORBIDDEN", "不能回報別人的廣告");

  // 用後端自己記的開始時間算，前端不能騙（給 1 秒誤差）
  const watchedSec = (Date.now() - imp.startedAt.getTime()) / 1000;
  if (watchedSec < imp.ad.durationSec - 1) throw new ApiError(400, "AD_NOT_FINISHED", "廣告還沒播完");

  // 條件寫在 where 裡：同一筆重複回報，也只會算一次
  const r = await prisma.adImpression.updateMany({
    where: { id, completedAt: null }, data: { completedAt: new Date() },
  });
  if (r.count === 1 && imp.kind === "STREAMER") {
    await prisma.user.update({
      where: { id: imp.stream.hostId }, data: { coins: { increment: STREAMER_REWARD } },
    });
  }
  res.json({ ok: true });
});

export default router;
