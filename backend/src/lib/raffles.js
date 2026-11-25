import { prisma } from "./prisma.js";

// 依權重抽一個人：權重越大，中獎機率越高
export function pickWinner(candidates) {
  const total = candidates.reduce((sum, c) => sum + c.weight, 0);
  let r = Math.random() * total;
  for (const c of candidates) {
    r -= c.weight;
    if (r < 0) return c;
  }
  return candidates.at(-1);
}

// 聊天訊息含關鍵字就自動報名（同一人只算一次）；有報名到就回傳 raffleId
export async function joinRaffleByKeyword(streamId, hostId, userId, text) {
  if (userId === hostId) return null;
  const raffle = await prisma.raffle.findFirst({
    where: { streamId, status: "OPEN", eligibility: "KEYWORD" },
  });
  if (!raffle || !text.includes(raffle.keyword)) return null;

  await prisma.raffleEntry.upsert({
    where: { raffleId_userId: { raffleId: raffle.id, userId } },
    create: { raffleId: raffle.id, userId },
    update: {},   // 已經報名過就什麼都不做
  });
  return raffle.id;
}