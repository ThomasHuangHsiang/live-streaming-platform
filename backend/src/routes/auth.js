import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { signToken, privateUser, isBanned } from "../middleware/auth.js";

const router = Router();
const thisYear = new Date().getFullYear();

const registerSchema = z.object({
  username: z.string().regex(/^[a-zA-Z0-9_]{3,20}$/),
  password: z.string().min(6).max(72),
  displayName: z.string().min(1).max(20),
  gender: z.enum(["MALE", "FEMALE", "OTHER", "UNDISCLOSED"]),
  birthYear: z
    .number()
    .int()
    .min(thisYear - 100)
    .max(thisYear),
  country: z.string().regex(/^([A-Z]{2}|OTHER)$/), // ISO 3166-1 alpha-2 code, or OTHER
});

router.post("/register", async (req, res) => {
  const data = registerSchema.parse(req.body);
  const exists = await prisma.user.findUnique({ where: { username: data.username } });
  if (exists) throw new ApiError(409, "USERNAME_TAKEN", "這個帳號已經有人用了");

  const { password, ...profile } = data;
  const user = await prisma.user.create({
    data: { ...profile, passwordHash: await bcrypt.hash(password, 10) },
  });
  res.status(201).json({ token: signToken(user), user: privateUser(user) });
});

router.post("/login", async (req, res) => {
  const { username, password } = z
    .object({ username: z.string(), password: z.string() })
    .parse(req.body);
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new ApiError(401, "WRONG_PASSWORD", "帳號或密碼錯誤");
  }
  if (isBanned(user)) throw new ApiError(403, "BANNED", "帳號已被停權");
  res.json({ token: signToken(user), user: privateUser(user) });
});

export default router;
