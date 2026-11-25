import fs from "node:fs";
import path from "node:path";
import { prisma } from "./prisma.js";

export const AD_COOLDOWN_SEC = 300; // minimum interval between two ad breaks by one streamer
export const STREAMER_REWARD = 1; // coins paid to the streamer per completed ad-break view
export const MAX_AD_SEC = 60;
export const MAX_AD_MB = 20;

// Ad videos live in UPLOAD_DIR/ads. In Docker, UPLOAD_DIR is a named volume, so files survive redeploys.
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "uploads");
export const AD_DIR = path.join(UPLOAD_DIR, "ads");
fs.mkdirSync(AD_DIR, { recursive: true });

// Served under /api so the existing Vite and Caddy proxy rules already forward it to the backend.
export const adVideoUrl = (file) => `/api/uploads/ads/${file}`;

// Ad fields exposed to viewers (no admin-only fields)
export const toAdDTO = (ad) => ({
  id: ad.id,
  sponsor: ad.sponsor,
  slogan: ad.slogan,
  durationSec: ad.durationSec,
  videoUrl: adVideoUrl(ad.videoFile),
});

// Pick a random active ad, or null if there is none.
export async function pickAd() {
  const ads = await prisma.ad.findMany({ where: { active: true } });
  if (ads.length === 0) return null;
  return ads[Math.floor(Math.random() * ads.length)];
}
