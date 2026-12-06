import express from "express";
import cors from "cors";
import { errorHandler } from "./lib/errors.js";
import { UPLOAD_DIR } from "./lib/ads.js";
import webhookRoutes from "./routes/webhook.js";
import authRoutes from "./routes/auth.js";
import meRoutes from "./routes/me.js";
import userRoutes from "./routes/users.js";
import streamRoutes from "./routes/streams.js";
import inviteRoutes from "./routes/invites.js";
import reportRoutes from "./routes/reports.js";
import adminAdRoutes from "./routes/adminAds.js";
import adminRoutes from "./routes/admin.js";
import pollRoutes from "./routes/polls.js";
import channelRoutes from "./routes/channels.js";
import subscriptionRoutes from "./routes/subscriptions.js";
import raffleRoutes from "./routes/raffles.js";
import adRoutes from "./routes/ads.js";

export const app = express();
app.use(cors());

// Mounted before express.json(): webhook signature verification needs the raw request body.
app.use("/api/livekit", webhookRoutes);
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/me", meRoutes);
app.use("/api/users", userRoutes);
app.use("/api/streams", streamRoutes);
app.use("/api/invites", inviteRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/admin/ads", adminAdRoutes); // must come before /api/admin
app.use("/api/admin", adminRoutes);
app.use("/api/polls", pollRoutes);
app.use("/api/channels", channelRoutes);
app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api/raffles", raffleRoutes);
app.use("/api/ads", adRoutes);
app.use("/api/uploads", express.static(UPLOAD_DIR, { maxAge: "7d" }));

app.use(errorHandler); // must be registered last
