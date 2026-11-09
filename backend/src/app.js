import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import meRoutes from "./routes/me.js";
import userRoutes from "./routes/users.js";
import { errorHandler } from "./lib/errors.js";
import streamRoutes from "./routes/streams.js";
import webhookRoutes from "./routes/webhook.js";

export const app = express();
app.use(cors());
app.use("/api/livekit", webhookRoutes);   // 一定要在 express.json() 前面
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/me", meRoutes);
app.use("/api/users", userRoutes);
app.use("/api/streams", streamRoutes);

app.use(errorHandler);   // 一定放最後