import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { requireAuth, requireAdmin, publicUser } from "../middleware/auth.js";
import { toStreamDTO, findLiveStream, endStream, getStreamDTO } from "../services/streams.js";

const router = Router();
router.use(requireAuth, requireAdmin);

const REPORT_BAN_DAYS = 7;

const shortUser = (u) => ({ id: u.id, username: u.username, displayName: u.displayName });

// User fields visible to admins
const adminUser = (u) => ({
  ...publicUser(u),
  coins: u.coins,
  bannedUntil: u.bannedUntil,
  createdAt: u.createdAt,
});

// Ban a user for the given number of days and end their live stream, if any.
async function banUser(userId, days) {
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new ApiError(404, "NOT_FOUND", "找不到這個使用者");
  if (target.role === "ADMIN") throw new ApiError(400, "VALIDATION_ERROR", "不能停權管理員");

  const until = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const user = await prisma.user.update({ where: { id: userId }, data: { bannedUntil: until } });

  const live = await prisma.stream.findFirst({ where: { hostId: userId, status: "LIVE" } });
  if (live) await endStream(live.id, "ADMIN_TERMINATED");
  return user;
}

// ---------- Overview ----------
router.get("/overview", async (req, res) => {
  // Midnight today in Taiwan time (UTC+8). The container runs in UTC.
  const twNow = new Date(Date.now() + 8 * 3600e3);
  twNow.setUTCHours(0, 0, 0, 0);
  const todayStart = new Date(twNow.getTime() - 8 * 3600e3);

  res.json({
    usersTotal: await prisma.user.count(),
    liveNow: await prisma.stream.count({ where: { status: "LIVE" } }),
    streamsToday: await prisma.stream.count({ where: { startedAt: { gte: todayStart } } }),
    reportsOpen: await prisma.report.count({ where: { status: "OPEN" } }),
  });
});

// ---------- Streams ----------
router.get("/streams", async (req, res) => {
  const status = req.query.status === "ENDED" ? "ENDED" : "LIVE";
  const rows = await prisma.stream.findMany({
    where: { status },
    include: { host: true },
    orderBy: { startedAt: "desc" },
    take: 50,
  });
  res.json(rows.map(toStreamDTO));
});

router.post("/streams/:id/terminate", async (req, res) => {
  z.object({ reason: z.string().max(200).optional() }).parse(req.body);
  const stream = await findLiveStream(req.params.id);
  await endStream(stream.id, "ADMIN_TERMINATED");
  res.json(await getStreamDTO(stream.id));
});

// ---------- Users ----------
router.get("/users", async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  const users = await prisma.user.findMany({
    where: q ? { OR: [{ username: { contains: q } }, { displayName: { contains: q } }] } : {},
    orderBy: { id: "desc" },
    take: 50,
  });
  res.json(users.map(adminUser));
});

router.post("/users/:id/coins", async (req, res) => {
  const { coins } = z
    .object({
      coins: z.number().int().min(0).max(100000000),
    })
    .parse(req.body);

  const targetId = Number(req.params.id);
  const target = await prisma.user.findUnique({ where: { id: targetId } });
  if (!target) throw new ApiError(404, "NOT_FOUND", "找不到這個使用者");

  const user = await prisma.user.update({
    where: { id: targetId },
    data: { coins },
  });
  res.json(adminUser(user));
});

router.post("/users/:id/ban", async (req, res) => {
  const { days } = z
    .object({
      reason: z.string().max(200).optional(),
      days: z.number().int().min(1).max(3650),
    })
    .parse(req.body);
  const user = await banUser(Number(req.params.id), days);
  res.json(adminUser(user));
});

router.post("/users/:id/unban", async (req, res) => {
  const user = await prisma.user.update({
    where: { id: Number(req.params.id) },
    data: { bannedUntil: null },
  });
  res.json(adminUser(user));
});

// ---------- Reports ----------
const toReportDTO = (r) => ({
  id: r.id,
  reason: r.reason,
  status: r.status,
  streamId: r.streamId,
  createdAt: r.createdAt,
  reporter: shortUser(r.reporter),
  target: shortUser(r.target),
});

router.get("/reports", async (req, res) => {
  const status = req.query.status === "RESOLVED" ? "RESOLVED" : "OPEN";
  const rows = await prisma.report.findMany({
    where: { status },
    include: { reporter: true, target: true },
    orderBy: { id: "desc" },
    take: 50,
  });
  res.json(rows.map(toReportDTO));
});

router.post("/reports/:id/resolve", async (req, res) => {
  const { action } = z.object({ action: z.enum(["DISMISS", "BAN"]) }).parse(req.body);
  const report = await prisma.report.findUnique({ where: { id: Number(req.params.id) } });
  if (!report || report.status !== "OPEN") {
    throw new ApiError(404, "NOT_FOUND", "檢舉不存在或已處理");
  }

  if (action === "BAN") await banUser(report.targetUserId, REPORT_BAN_DAYS);

  const updated = await prisma.report.update({
    where: { id: report.id },
    data: { status: "RESOLVED" },
    include: { reporter: true, target: true },
  });
  res.json(toReportDTO(updated));
});

export default router;
