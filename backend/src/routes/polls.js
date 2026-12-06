import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { io, streamRoom } from "../socket/index.js";
import { toPollDTO, closePoll } from "../services/polls.js";

const router = Router();

router.post("/:id/vote", requireAuth, async (req, res) => {
  const { optionIndex } = z
    .object({
      optionIndex: z.number().int().min(0),
    })
    .parse(req.body);

  const poll = await prisma.poll.findUnique({
    where: { id: Number(req.params.id) },
  });
  if (!poll) throw new ApiError(404, "NOT_FOUND", "找不到這個投票");
  if (poll.status !== "OPEN" || poll.endsAt <= new Date()) {
    throw new ApiError(400, "VALIDATION_ERROR", "投票已經結束");
  }
  if (optionIndex >= poll.options.length) {
    throw new ApiError(400, "VALIDATION_ERROR", "選項不存在");
  }

  try {
    await prisma.pollVote.create({
      data: { pollId: poll.id, userId: req.user.id, optionIndex },
    });
  } catch (err) {
    if (err.code === "P2002") {
      throw new ApiError(409, "ALREADY_VOTED", "你已經投過票了");
    }
    throw err;
  }

  const dto = await toPollDTO(poll, req.user.id);
  io.to(streamRoom(poll.streamId)).emit("poll:updated", {
    pollId: poll.id,
    counts: dto.counts,
  });

  res.json(dto);
});

// Close a poll early (host only)
router.post("/:id/close", requireAuth, async (req, res) => {
  const poll = await prisma.poll.findUnique({
    where: { id: Number(req.params.id) },
    include: { stream: true },
  });
  if (!poll) throw new ApiError(404, "NOT_FOUND", "找不到這個投票");
  if (poll.stream.hostId !== req.user.id) {
    throw new ApiError(403, "FORBIDDEN", "只有主播可以結束投票");
  }

  const closed = await closePoll(poll.id);
  res.json(closed ?? (await toPollDTO(poll, req.user.id)));
});

export default router;
