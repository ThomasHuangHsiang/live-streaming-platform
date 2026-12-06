import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { publicUser } from "../middleware/auth.js";

const router = Router();

// Compact stream summary for profile pages
const streamSummary = (s) => ({
  id: s.id,
  title: s.title,
  status: s.status,
  startedAt: s.startedAt,
  endedAt: s.endedAt,
});

router.get("/:username", async (req, res) => {
  const user = await prisma.user.findUnique({ where: { username: req.params.username } });
  if (!user) throw new ApiError(404, "NOT_FOUND", "找不到這個使用者");

  const liveStream = await prisma.stream.findFirst({ where: { hostId: user.id, status: "LIVE" } });
  const pastStreams = await prisma.stream.findMany({
    where: { hostId: user.id, status: "ENDED" },
    orderBy: { startedAt: "desc" },
    take: 10,
  });

  res.json({
    user: publicUser(user),
    liveStream: liveStream ? streamSummary(liveStream) : null,
    pastStreams: pastStreams.map(streamSummary),
  });
});

export default router;
