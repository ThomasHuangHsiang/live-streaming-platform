import express, { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { webhookReceiver } from "../lib/livekit.js";
import { endStream } from "../services/streams.js";

const router = Router();

// LiveKit webhooks: end streams when rooms close and record viewer sessions for audience stats.
// express.raw keeps the original body, which is required to verify the signature.
router.post("/webhook", express.raw({ type: "application/webhook+json" }), async (req, res) => {
  const event = await webhookReceiver().receive(req.body.toString(), req.get("Authorization"));
  const streamId = Number(event.room?.name?.replace("stream-", ""));
  if (!streamId) return res.sendStatus(200);

  if (event.event === "room_finished") {
    await endStream(streamId, "ROOM_CLOSED");
  }

  const identity = event.participant?.identity ?? "";
  const isViewer = identity.startsWith("viewer-") || identity.startsWith("guest-");

  if (event.event === "participant_joined" && isViewer) {
    const userId = identity.startsWith("viewer-") ? Number(identity.split("-")[1]) : null;
    await prisma.watchSession.create({ data: { streamId, identity, userId } });
  }
  if (event.event === "participant_left" && isViewer) {
    await prisma.watchSession.updateMany({
      where: { streamId, identity, leftAt: null },
      data: { leftAt: new Date() },
    });
  }
  res.sendStatus(200);
});

export default router;
