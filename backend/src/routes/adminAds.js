import { Router } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../lib/errors.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { AD_DIR, MAX_AD_SEC, MAX_AD_MB, adVideoUrl } from "../lib/ads.js";

const router = Router();
router.use(requireAuth, requireAdmin);

// Accept MP4 and WebM only. Files get a timestamp plus random suffix to avoid name collisions.
const EXT = { "video/mp4": ".mp4", "video/webm": ".webm" };
const upload = multer({
  storage: multer.diskStorage({
    destination: AD_DIR,
    filename: (req, file, cb) =>
      cb(null, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: MAX_AD_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (EXT[file.mimetype]) cb(null, true);
    else cb(new ApiError(400, "BAD_FILE_TYPE", "只接受 mp4 或 webm 影片"));
  },
});

// Run multer and convert its errors to ApiError.
function receiveVideo(req, res) {
  return new Promise((resolve, reject) => {
    upload.single("video")(req, res, (err) => {
      if (!err) return resolve();
      if (err.code === "LIMIT_FILE_SIZE") {
        return reject(new ApiError(400, "FILE_TOO_LARGE", `影片不能超過 ${MAX_AD_MB}MB`));
      }
      reject(err instanceof ApiError ? err : new ApiError(400, "UPLOAD_FAILED", "影片上傳失敗"));
    });
  });
}

const toAdminDTO = (ad, plays = 0, completed = 0) => ({
  id: ad.id,
  sponsor: ad.sponsor,
  slogan: ad.slogan,
  durationSec: ad.durationSec,
  active: ad.active,
  createdAt: ad.createdAt,
  videoUrl: adVideoUrl(ad.videoFile),
  plays,
  completed,
});

// List all ads with play and completion counts.
router.get("/", async (req, res) => {
  const ads = await prisma.ad.findMany({ orderBy: { id: "desc" } });
  const plays = await prisma.adImpression.groupBy({ by: ["adId"], _count: { _all: true } });
  const done = await prisma.adImpression.groupBy({
    by: ["adId"],
    where: { completedAt: { not: null } },
    _count: { _all: true },
  });
  const countOf = (rows, id) => rows.find((r) => r.adId === id)?._count._all ?? 0;
  res.json(ads.map((ad) => toAdminDTO(ad, countOf(plays, ad.id), countOf(done, ad.id))));
});

// Upload a new ad. multipart/form-data: a "video" file plus sponsor, slogan and durationSec fields.
router.post("/", async (req, res) => {
  await receiveVideo(req, res);
  if (!req.file) throw new ApiError(400, "VALIDATION_ERROR", "請選擇影片檔");

  const parsed = z
    .object({
      sponsor: z.string().trim().min(1).max(50),
      slogan: z.string().trim().max(100).default(""),
      durationSec: z.coerce.number().int().min(1).max(MAX_AD_SEC), // form fields arrive as strings
    })
    .safeParse(req.body);

  if (!parsed.success) {
    await fs.unlink(req.file.path).catch(() => {}); // discard the uploaded file
    throw new ApiError(400, "VALIDATION_ERROR", `欄位格式不正確（影片最長 ${MAX_AD_SEC} 秒）`);
  }

  const ad = await prisma.ad.create({
    data: { ...parsed.data, videoFile: req.file.filename },
  });
  res.status(201).json(toAdminDTO(ad));
});

// Update active state, sponsor or slogan.
router.patch("/:id", async (req, res) => {
  const data = z
    .object({
      active: z.boolean().optional(),
      sponsor: z.string().trim().min(1).max(50).optional(),
      slogan: z.string().trim().max(100).optional(),
    })
    .parse(req.body);
  const ad = await prisma.ad.update({ where: { id: Number(req.params.id) }, data });
  res.json(toAdminDTO(ad));
});

// Only ads that were never played can be deleted; played ads are referenced by impressions
// and should be deactivated instead.
router.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const ad = await prisma.ad.findUnique({ where: { id } });
  if (!ad) throw new ApiError(404, "NOT_FOUND", "找不到這支廣告");
  const used = await prisma.adImpression.count({ where: { adId: id } });
  if (used > 0) throw new ApiError(409, "AD_IN_USE", "這支廣告已經播過了，不能刪除，請改成下架");

  await prisma.ad.delete({ where: { id } });
  await fs.unlink(path.join(AD_DIR, ad.videoFile)).catch(() => {});
  res.json({ ok: true });
});

export default router;
