import { Router } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { createConnection } from "../lib/livekit.js";
import { requireAuth, optionalAuth } from "../middleware/auth.js";
import { toStreamDTO, findLiveStream, endStream } from "../services/streams.js";

const router = Router();

// 直播中列表，人多的排前面
router.get("/", async (req, res) => {
  const rows = await prisma.stream.findMany({ where: { status: "LIVE" }, include: { host: true } });
  res.json(rows.map(toStreamDTO).sort((a, b) => b.viewerCount - a.viewerCount));
});

router.get("/:id", async (req, res) => {
  const s = await prisma.stream.findUnique({ where: { id: Number(req.params.id) }, include: { host: true } });
  if (!s) throw new ApiError(404, "NOT_FOUND", "找不到這場直播");
  res.json(toStreamDTO(s));
});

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

// 觀眾拿通行證（訪客也可以）
router.post("/:id/viewer-token", optionalAuth, async (req, res) => {
  const stream = await findLiveStream(req.params.id);
  const rand = crypto.randomUUID().slice(0, 8);
  const identity = req.user ? `viewer-${req.user.id}-${rand.slice(0, 4)}` : `guest-${rand}`;
  res.json(await createConnection({
    streamId: stream.id, identity, name: req.user?.displayName ?? "訪客", role: "viewer",
  }));
});

// 主播結束直播
router.post("/:id/end", requireAuth, async (req, res) => {
  const stream = await findLiveStream(req.params.id);
  if (stream.hostId !== req.user.id) throw new ApiError(403, "FORBIDDEN", "只有主播可以結束直播");
  await endStream(stream.id, "HOST_ENDED");
  const s = await prisma.stream.findUnique({ where: { id: stream.id }, include: { host: true } });
  res.json(toStreamDTO(s));
});

export default router;