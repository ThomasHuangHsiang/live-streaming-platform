import { prisma } from "./prisma.js";

export const SUB_PRICE = 300; // virtual coins per subscription period
export const SUB_DAYS = 30; // length of one subscription period
export const STREAMER_SHARE = 0.5; // fraction of the price paid to the streamer

// Whether the user currently has an active subscription to the streamer
export async function isSubscribed(userId, streamerId) {
  if (!userId) return false;
  const sub = await prisma.subscription.findUnique({
    where: { userId_streamerId: { userId, streamerId } },
  });
  return !!sub && sub.expiresAt > new Date();
}
