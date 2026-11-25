import fs from "node:fs";
import path from "node:path";
import { prisma } from "./prisma.js";

export const AD_COOLDOWN_SEC = 300;   // 主播兩次插播至少隔 5 分鐘
export const STREAMER_REWARD = 1;     // 主播插播的廣告，每位觀眾看完分給主播 1 幣
export const MAX_AD_SEC = 60;         // 廣告影片最長 60 秒
export const MAX_AD_MB = 20;          // 廣告影片最大 20MB

// 影片存放位置：開發時是 backend/uploads/ads，Docker 裡是 /app/uploads/ads（掛 volume，重新部署不會不見）
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "uploads");
export const AD_DIR = path.join(UPLOAD_DIR, "ads");
fs.mkdirSync(AD_DIR, { recursive: true });

// 影片網址放在 /api 底下，Vite 和 Caddy 本來就會把 /api 轉給後端，不用另外設定
export const adVideoUrl = (file) => `/api/uploads/ads/${file}`;

// 給觀眾的廣告資料（不含管理用欄位）
export const toAdDTO = (ad) => ({
  id: ad.id, sponsor: ad.sponsor, slogan: ad.slogan,
  durationSec: ad.durationSec, videoUrl: adVideoUrl(ad.videoFile),
});

// 從「已上架」的廣告隨機挑一支；一支都沒有就回傳 null
export async function pickAd() {
  const ads = await prisma.ad.findMany({ where: { active: true } });
  if (ads.length === 0) return null;
  return ads[Math.floor(Math.random() * ads.length)];
}
