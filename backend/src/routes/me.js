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

export default router;