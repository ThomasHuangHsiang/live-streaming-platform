import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, privateUser } from "../middleware/auth.js";

const router = Router();
const thisYear = new Date().getFullYear();

router.get("/", requireAuth, (req, res) => {
  res.json(privateUser(req.user));
});

router.patch("/", requireAuth, async (req, res) => {
  const data = z.object({
    displayName: z.string().min(1).max(20).optional(),
    bio: z.string().max(200).optional(),
    avatarUrl: z.string().url().nullable().optional(),
    gender: z.enum(["MALE", "FEMALE", "OTHER", "UNDISCLOSED"]).optional(),
    birthYear: z.number().int().min(thisYear - 100).max(thisYear).optional(),
    country: z.string().regex(/^([A-Z]{2}|OTHER)$/).optional(),
  }).parse(req.body);
  const user = await prisma.user.update({ where: { id: req.user.id }, data });
  res.json(privateUser(user));
});

router.get("/fan-stats", requireAuth, async (req, res) => {
  const days = [7, 30].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const where = { stream: { hostId: req.user.id }, joinedAt: { gte: since } };

  // 登入觀眾（去掉重複）和訪客人次
  const sessions = await prisma.watchSession.findMany({
    where: { ...where, userId: { not: null } },
    select: { userId: true },
    distinct: ["userId"],
  });
  const guestSessions = await prisma.watchSession.count({
    where: { ...where, userId: null },
  });

  const viewers = await prisma.user.findMany({
    where: { id: { in: sessions.map((s) => s.userId) } },
    select: { gender: true, birthYear: true, country: true },
  });

  // 少於 5 人時只回傳 tooFew: true，避免從分組數字反推出是誰
  if (viewers.length < 5) {
    return res.json({ days, totalViewers: viewers.length, guestSessions, tooFew: true });
  }

  const thisYear = new Date().getFullYear();
  const ageGroup = (birthYear) => {
    if (!birthYear) return "UNKNOWN";
    const age = thisYear - birthYear;
    if (age < 18) return "UNDER_18";
    if (age <= 24) return "18_24";
    if (age <= 34) return "25_34";
    if (age <= 44) return "35_44";
    return "45_PLUS";
  };

  // 國家取前 5 名，第 6 名以後併成 OTHERS
  const allCountries = countBy(viewers, (v) => v.country);
  const countries = allCountries.slice(0, 5);
  const rest = allCountries.slice(5).reduce((sum, c) => sum + c.count, 0);
  if (rest > 0) countries.push({ key: "OTHERS", count: rest });

  res.json({
    days,
    totalViewers: viewers.length,
    guestSessions,
    tooFew: false,
    gender: countBy(viewers, (v) => v.gender),
    ageGroups: countBy(viewers, (v) => ageGroup(v.birthYear)),
    countries,
  });
});

// 依某個欄位分組，算每組幾個人，人多的排前面
function countBy(list, keyFn) {
  const map = new Map();
  for (const item of list) {
    const key = keyFn(item);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
}

// 模擬儲值虛擬幣
router.post("/topup", requireAuth, async (req, res) => {
  const { amount } = z.object({
    amount: z.number().int().min(100).max(10000),
  }).parse(req.body);

  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: { coins: { increment: amount } },
  });

  res.json({ coins: user.coins });
});

export default router;