import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import meRoutes from "./routes/me.js";
import userRoutes from "./routes/users.js";
import { errorHandler } from "./lib/errors.js";
import streamRoutes from "./routes/streams.js";
import webhookRoutes from "./routes/webhook.js";
import inviteRoutes from "./routes/invites.js";   // 加在其他 import 旁邊
import reportRoutes from "./routes/reports.js";
import adminRoutes from "./routes/admin.js";
import pollRoutes from "./routes/polls.js";
import channelRoutes from "./routes/channels.js";
import subscriptionRoutes from "./routes/subscriptions.js";
import raffleRoutes from "./routes/raffles.js";
import adRoutes from "./routes/ads.js";
import adminAdRoutes from "./routes/adminAds.js";
import { UPLOAD_DIR } from "./lib/ads.js";


export const app = express();
app.use(cors());
app.use("/api/livekit", webhookRoutes);   // 一定要在 express.json() 前面
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/me", meRoutes);
app.use("/api/users", userRoutes);
app.use("/api/streams", streamRoutes);
app.use("/api/invites", inviteRoutes);            // 加在 app.use("/api/streams", ...) 下面
app.use("/api/reports", reportRoutes);
app.use("/api/admin/ads", adminAdRoutes);        // 6-2 一定要放在 /api/admin 前面
app.use("/api/admin", adminRoutes);
app.use("/api/polls", pollRoutes);
app.use("/api/channels", channelRoutes);
app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api/raffles", raffleRoutes);
app.use("/api/ads", adRoutes);
app.use("/api/uploads", express.static(UPLOAD_DIR, { maxAge: "7d" }));   // 6-2 廣告影片
app.use(errorHandler);   // 一定放最後