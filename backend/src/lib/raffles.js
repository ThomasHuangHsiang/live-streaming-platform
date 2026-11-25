import { prisma } from "./prisma.js";

// Weighted random pick: a higher weight means a higher chance of winning.
export function pickWinner(candidates) {
  const total = candidates.reduce((sum, c) => sum + c.weight, 0);
  let r = Math.random() * total;
  for (const c of candidates) {
    r -= c.weight;
    if (r < 0) return c;
  }
  return candidates.at(-1);
}

// If the chat message contains the keyword of the stream's open raffle, enter the user
// (once per user). Returns the raffle id on a match, otherwise null.
export async function joinRaffleByKeyword(streamId, hostId, userId, text) {
  if (userId === hostId) return null;
  const raffle = await prisma.raffle.findFirst({
    where: { streamId, status: "OPEN", eligibility: "KEYWORD" },
  });
  if (!raffle || !text.includes(raffle.keyword)) return null;

  await prisma.raffleEntry.upsert({
    where: { raffleId_userId: { raffleId: raffle.id, userId } },
    create: { raffleId: raffle.id, userId },
    update: {}, // already entered
  });
  return raffle.id;
}
