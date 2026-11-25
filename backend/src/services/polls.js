import { prisma } from "../lib/prisma.js";
import { io, streamRoom } from "../socket/index.js";

// Build the poll DTO with the vote count of each option and the caller's own vote.
export async function toPollDTO(poll, userId = null) {
  const groups = await prisma.pollVote.groupBy({
    by: ["optionIndex"],
    where: { pollId: poll.id },
    _count: { _all: true },
  });

  const counts = poll.options.map(
    (_, i) => groups.find((g) => g.optionIndex === i)?._count._all ?? 0,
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

// Close the poll and broadcast poll:ended. The status condition makes this idempotent,
// so a manual close and the timer cannot both fire.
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
