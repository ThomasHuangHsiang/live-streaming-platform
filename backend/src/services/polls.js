import { prisma } from "../lib/prisma.js";
import { io, streamRoom } from "../socket/index.js";

// 算出各選項票數並組出 Poll 格式
export async function toPollDTO(poll, userId = null) {
  const groups = await prisma.pollVote.groupBy({
    by: ["optionIndex"],
    where: { pollId: poll.id },
    _count: { _all: true },
  });

  const counts = poll.options.map(
    (_, i) => groups.find((g) => g.optionIndex === i)?._count._all ?? 0
  );

  let myVote = null;
  if (userId) {
    const vote = await prisma.pollVote.findUnique({
      where: { pollId_userId: { pollId: poll.id, userId } },
    });
    if (vote) myVote = vote.optionIndex;
  }

  return {
    id: poll.id,
    streamId: poll.streamId,
    question: poll.question,
    options: poll.options,
    counts,
    status: poll.status,
    endsAt: poll.endsAt,
    myVote,
  };
}

// 關閉投票並廣播 poll:ended（用 status: "OPEN" 避免手動關與計時器重複觸發）
export async function closePoll(pollId) {
  const r = await prisma.poll.updateMany({
    where: { id: pollId, status: "OPEN" },
    data: { status: "CLOSED" },
  });
  if (r.count === 0) return null;

  const poll = await prisma.poll.findUnique({ where: { id: pollId } });
  const dto = await toPollDTO(poll);
  io.to(streamRoom(poll.streamId)).emit("poll:ended", dto);
  return dto;
}