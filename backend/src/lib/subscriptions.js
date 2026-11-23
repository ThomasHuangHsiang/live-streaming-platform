import { prisma } from "./prisma.js";

export const SUB_PRICE = 300;        // 一次訂閱要幾個虛擬幣
export const SUB_DAYS = 30;          // 一次訂閱幾天
export const STREAMER_SHARE = 0.5;   // 主播分到的比例

// 這個人現在有沒有訂閱這位主播
export async function isSubscribed(userId, streamerId) {
  if (!userId) return false;
  const sub = await prisma.subscription.findUnique({
    where: { userId_streamerId: { userId, streamerId } },
  });
  return !!sub && sub.expiresAt > new Date();
}