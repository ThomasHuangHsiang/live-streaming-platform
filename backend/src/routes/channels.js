import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

// The signed-in user's loyalty points and level in a streamer's channel
router.get("/:streamerId/points", requireAuth, async (req, res) => {
  const streamerId = Number(req.params.streamerId);
  if (!Number.isInteger(streamerId) || streamerId <= 0) {
    throw new ApiError(400, "VALIDATION_ERROR", "主播 ID 格式不正確");
  }

  const row = await prisma.loyaltyPoint.findUnique({
    where: { userId_streamerId: { userId: req.user.id, streamerId } },
  });
  const points = row?.points ?? 0;

  res.json({ points, level: Math.floor(points / 100) });
});

export default router;
