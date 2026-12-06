import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.post("/", requireAuth, async (req, res) => {
  const { targetUserId, streamId, reason } = z
    .object({
      targetUserId: z.number().int(),
      streamId: z.number().int().optional(),
      reason: z.string().min(1).max(200),
    })
    .parse(req.body);

  if (targetUserId === req.user.id) throw new ApiError(400, "VALIDATION_ERROR", "不能檢舉自己");
  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) throw new ApiError(404, "NOT_FOUND", "找不到這個使用者");

  const report = await prisma.report.create({
    data: { reporterId: req.user.id, targetUserId, streamId, reason },
  });
  res.status(201).json({ id: report.id });
});

export default router;
