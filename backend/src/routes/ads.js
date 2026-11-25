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
const lastBreakAt = new Map(); // streamId -> time of the last ad break (in memory only)

// The host and subscribers skip ads. Guests (userId = null) always see them.
async function needsAd(userId, hostId) {
  if (userId === hostId) return false;
  return !(await isSubscribed(userId, hostId));
}

// Pre-roll ad, requested when a viewer enters a stream.
router.post("/preroll", optionalAuth, async (req, res) => {
  const { streamId } = z.object({ streamId: z.number().int() }).parse(req.body);
  const stream = await findLiveStream(streamId);
  const userId = req.user?.id ?? null;

  if (!(await needsAd(userId, stream.hostId))) return res.json({ ad: null });
  const ad = await pickAd();
  if (!ad) return res.json({ ad: null });

  const impression = await prisma.adImpression.create({
    data: { adId: ad.id, kind: "PLATFORM", streamId, userId },
  });
  res.json({ ad: toAdDTO(ad), impressionId: impression.id });
});

// Mid-roll ad break triggered by the host.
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

  // Send only to connections that should see ads, with one impression each.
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

// Mark an impression as completed.
router.post("/impressions/:id/complete", optionalAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw new ApiError(404, "NOT_FOUND", "找不到這則廣告紀錄");
  const imp = await prisma.adImpression.findUnique({
    where: { id },
    include: { stream: true, ad: true },
  });
  if (!imp) throw new ApiError(404, "NOT_FOUND", "找不到這則廣告紀錄");
  if (imp.userId !== (req.user?.id ?? null)) {
    throw new ApiError(403, "FORBIDDEN", "不能回報別人的廣告");
  }

  // Use the server-side start time so clients cannot skip ahead (1 second tolerance).
  const watchedSec = (Date.now() - imp.startedAt.getTime()) / 1000;
  if (watchedSec < imp.ad.durationSec - 1) {
    throw new ApiError(400, "AD_NOT_FINISHED", "廣告還沒播完");
  }

  // The completedAt condition ensures a repeated report is counted only once.
  const r = await prisma.adImpression.updateMany({
    where: { id, completedAt: null },
    data: { completedAt: new Date() },
  });
  if (r.count === 1 && imp.kind === "STREAMER") {
    await prisma.user.update({
      where: { id: imp.stream.hostId },
      data: { coins: { increment: STREAMER_REWARD } },
    });
  }
  res.json({ ok: true });
});

export default router;
