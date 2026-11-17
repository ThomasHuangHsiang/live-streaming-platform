import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { createConnection } from "../lib/livekit.js";
import { requireAuth } from "../middleware/auth.js";
import { findLiveStream, getStreamDTO, broadcastCostreamers } from "../services/streams.js";

const router = Router();

// 找出「寄給我、還沒回覆」的邀請，找不到就丟 404
async function findMyPendingInvite(inviteId, userId) {
  const invite = await prisma.coStreamInvite.findUnique({ where: { id: Number(inviteId) } });
  if (!invite || invite.toUserId !== userId || invite.status !== "PENDING") {
    throw new ApiError(404, "NOT_FOUND", "邀請不存在或已失效");
  }
  return invite;
}

// 接受邀請
router.post("/:id/accept", requireAuth, async (req, res) => {
  const invite = await findMyPendingInvite(req.params.id, req.user.id);
  const stream = await findLiveStream(invite.streamId);   // 主播已經下播的話會丟 404

  // 自己正在開台的話，不能同時去別人台上
  const myLive = await prisma.stream.findFirst({ where: { hostId: req.user.id, status: "LIVE" } });
  if (myLive) throw new ApiError(409, "ALREADY_LIVE", "請先結束自己的直播再加入同台");

  await prisma.coStreamInvite.update({ where: { id: invite.id }, data: { status: "ACCEPTED" } });

  // 發一張「可以開鏡頭」的通行證，房間是主播的那間
  const connection = await createConnection({
    streamId: stream.id,
    identity: `user-${req.user.id}`,
    name: req.user.displayName,
    role: "costreamer",
  });

  await broadcastCostreamers(stream.id);   // 通知觀眾和主播：有人上台了
  res.json({ stream: await getStreamDTO(stream.id), connection });
});

// 拒絕邀請
router.post("/:id/decline", requireAuth, async (req, res) => {
  const invite = await findMyPendingInvite(req.params.id, req.user.id);
  const updated = await prisma.coStreamInvite.update({
    where: { id: invite.id },
    data: { status: "DECLINED" },
  });
  res.json({ id: updated.id, status: updated.status });
});

export default router;