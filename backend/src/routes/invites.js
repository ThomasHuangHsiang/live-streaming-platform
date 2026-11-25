import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { createConnection } from "../lib/livekit.js";
import { requireAuth } from "../middleware/auth.js";
import { findLiveStream, getStreamDTO, broadcastCostreamers } from "../services/streams.js";

const router = Router();

// A pending invite addressed to the user, or 404
async function findMyPendingInvite(inviteId, userId) {
  const invite = await prisma.coStreamInvite.findUnique({ where: { id: Number(inviteId) } });
  if (!invite || invite.toUserId !== userId || invite.status !== "PENDING") {
    throw new ApiError(404, "NOT_FOUND", "邀請不存在或已失效");
  }
  return invite;
}

router.post("/:id/accept", requireAuth, async (req, res) => {
  const invite = await findMyPendingInvite(req.params.id, req.user.id);
  const stream = await findLiveStream(invite.streamId);

  // A user who is live cannot join another stream at the same time.
  const myLive = await prisma.stream.findFirst({ where: { hostId: req.user.id, status: "LIVE" } });
  if (myLive) throw new ApiError(409, "ALREADY_LIVE", "請先結束自己的直播再加入同台");

  await prisma.coStreamInvite.update({ where: { id: invite.id }, data: { status: "ACCEPTED" } });

  // Publish-enabled token for the host's room
  const connection = await createConnection({
    streamId: stream.id,
    identity: `user-${req.user.id}`,
    name: req.user.displayName,
    role: "costreamer",
  });

  await broadcastCostreamers(stream.id);
  res.json({ stream: await getStreamDTO(stream.id), connection });
});

router.post("/:id/decline", requireAuth, async (req, res) => {
  const invite = await findMyPendingInvite(req.params.id, req.user.id);
  const updated = await prisma.coStreamInvite.update({
    where: { id: invite.id },
    data: { status: "DECLINED" },
  });
  res.json({ id: updated.id, status: updated.status });
});

export default router;
