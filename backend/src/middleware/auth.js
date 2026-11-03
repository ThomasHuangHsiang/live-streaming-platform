import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";

export function signToken(user) {
  return jwt.sign({ uid: user.id }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

export async function getUserFromToken(token) {
  try {
    const { uid } = jwt.verify(token, process.env.JWT_SECRET);
    return await prisma.user.findUnique({ where: { id: uid } });
  } catch {
    return null;
  }
}

export const isBanned = (user) => !!user.bannedUntil && user.bannedUntil > new Date();

// 對外公開的使用者資料（不含密碼、虛擬幣）
export function publicUser(u) {
  return { id: u.id, username: u.username, displayName: u.displayName, avatarUrl: u.avatarUrl, bio: u.bio, role: u.role };
}

// 有帶 token 就把使用者放進 req.user，沒帶也放行（訪客）
export async function optionalAuth(req, res, next) {
  const header = req.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  req.user = token ? await getUserFromToken(token) : null;
  next();
}

// 一定要登入
export async function requireAuth(req, res, next) {
  await optionalAuth(req, res, () => {});
  if (!req.user) throw new ApiError(401, "UNAUTHORIZED", "請先登入");
  if (isBanned(req.user)) throw new ApiError(403, "BANNED", "帳號已被停權");
  next();
}

// 一定要是管理員（放在 requireAuth 後面）
export function requireAdmin(req, res, next) {
  if (req.user?.role !== "ADMIN") throw new ApiError(403, "FORBIDDEN", "需要管理員權限");
  next();
}

// 只用在 /api/me、註冊、登入的回傳；絕對不要用在看別人的 API
export function privateUser(u) {
  return { ...publicUser(u), coins: u.coins, gender: u.gender, birthYear: u.birthYear, country: u.country };
}