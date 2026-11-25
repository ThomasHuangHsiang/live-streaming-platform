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
  const data = z
    .object({
      displayName: z.string().min(1).max(20).optional(),
      bio: z.string().max(200).optional(),
      avatarUrl: z.string().url().nullable().optional(),
      gender: z.enum(["MALE", "FEMALE", "OTHER", "UNDISCLOSED"]).optional(),
      birthYear: z
        .number()
        .int()
        .min(thisYear - 100)
        .max(thisYear)
        .optional(),
      country: z
        .string()
        .regex(/^([A-Z]{2}|OTHER)$/)
        .optional(),
    })
    .parse(req.body);
  const user = await prisma.user.update({ where: { id: req.user.id }, data });
  res.json(privateUser(user));
});

// Audience demographics of the signed-in streamer over the last 7 or 30 days
router.get("/fan-stats", requireAuth, async (req, res) => {
  const days = [7, 30].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const where = { stream: { hostId: req.user.id }, joinedAt: { gte: since } };

  // Distinct signed-in viewers, plus the number of guest sessions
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

  // With fewer than five viewers, return no breakdown so individuals cannot be identified.
  if (viewers.length < 5) {
    return res.json({ days, totalViewers: viewers.length, guestSessions, tooFew: true });
  }

  const ageGroup = (birthYear) => {
    if (!birthYear) return "UNKNOWN";
    const age = thisYear - birthYear;
    if (age < 18) return "UNDER_18";
    if (age <= 24) return "18_24";
    if (age <= 34) return "25_34";
    if (age <= 44) return "35_44";
    return "45_PLUS";
  };

  // Top five countries; the rest are merged into OTHERS.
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

// Count items per key, largest group first
function countBy(list, keyFn) {
  const map = new Map();
  for (const item of list) {
    const key = keyFn(item);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
}

// Simulated top-up of virtual coins (no real payment)
router.post("/topup", requireAuth, async (req, res) => {
  const { amount } = z
    .object({
      amount: z.number().int().min(100).max(10000),
    })
    .parse(req.body);

  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: { coins: { increment: amount } },
  });

  res.json({ coins: user.coins });
});

export default router;
