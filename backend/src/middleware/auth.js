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

// Profile fields that are safe to show to anyone
export function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
    bio: u.bio,
    role: u.role,
  };
}

// Sets req.user when a valid token is present; guests continue with req.user = null.
export async function optionalAuth(req, res, next) {
  const header = req.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  req.user = token ? await getUserFromToken(token) : null;
  next();
}

// Rejects guests and banned users.
export async function requireAuth(req, res, next) {
  await optionalAuth(req, res, () => {});
  if (!req.user) throw new ApiError(401, "UNAUTHORIZED", "請先登入");
  if (isBanned(req.user)) throw new ApiError(403, "BANNED", "帳號已被停權");
  next();
}

// Use after requireAuth.
export function requireAdmin(req, res, next) {
  if (req.user?.role !== "ADMIN") throw new ApiError(403, "FORBIDDEN", "需要管理員權限");
  next();
}

// Includes private fields. Only return this for the user's own account
// (/api/me, register, login), never when showing another user.
export function privateUser(u) {
  return {
    ...publicUser(u),
    coins: u.coins,
    gender: u.gender,
    birthYear: u.birthYear,
    country: u.country,
  };
}
