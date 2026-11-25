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
router.use(requireAuth, requireAdmin);   // 整個檔案都只有管理員能用

// ---- 上傳設定：只收 mp4 / webm，存到 uploads/ads，檔名用時間 + 亂碼避免撞名 ----
const EXT = { "video/mp4": ".mp4", "video/webm": ".webm" };
const upload = multer({
  storage: multer.diskStorage({
    destination: AD_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: MAX_AD_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (EXT[file.mimetype]) cb(null, true);
    else cb(new ApiError(400, "BAD_FILE_TYPE", "只接受 mp4 或 webm 影片"));
  },
});

// 把 multer 的錯誤轉成我們的中文錯誤格式
function receiveVideo(req, res) {
  return new Promise((resolve, reject) => {
    upload.single("video")(req, res, (err) => {
      if (!err) return resolve();
      if (err.code === "LIMIT_FILE_SIZE") return reject(new ApiError(400, "FILE_TOO_LARGE", `影片不能超過 ${MAX_AD_MB}MB`));
      reject(err instanceof ApiError ? err : new ApiError(400, "UPLOAD_FAILED", "影片上傳失敗"));
    });
  });
}

const toAdminDTO = (ad, plays = 0, completed = 0) => ({
  id: ad.id, sponsor: ad.sponsor, slogan: ad.slogan, durationSec: ad.durationSec,
  active: ad.active, createdAt: ad.createdAt, videoUrl: adVideoUrl(ad.videoFile), plays, completed,
});

// 列出所有廣告，附上播放次數和看完次數
router.get("/", async (req, res) => {
  const ads = await prisma.ad.findMany({ orderBy: { id: "desc" } });
  const plays = await prisma.adImpression.groupBy({ by: ["adId"], _count: { _all: true } });
  const done = await prisma.adImpression.groupBy({
    by: ["adId"], where: { completedAt: { not: null } }, _count: { _all: true },
  });
  const countOf = (rows, id) => rows.find((r) => r.adId === id)?._count._all ?? 0;
  res.json(ads.map((ad) => toAdminDTO(ad, countOf(plays, ad.id), countOf(done, ad.id))));
});

// 上傳新廣告（multipart/form-data：video 檔案 + sponsor、slogan、durationSec 文字欄位）
router.post("/", async (req, res) => {
  await receiveVideo(req, res);
  if (!req.file) throw new ApiError(400, "VALIDATION_ERROR", "請選擇影片檔");

  const parsed = z.object({
    sponsor: z.string().trim().min(1).max(50),
    slogan: z.string().trim().max(100).default(""),
    durationSec: z.coerce.number().int().min(1).max(MAX_AD_SEC),   // 表單送來的都是字串，coerce 轉成數字
  }).safeParse(req.body);

  if (!parsed.success) {
    await fs.unlink(req.file.path).catch(() => {});   // 欄位不對就把剛存的影片刪掉
    throw new ApiError(400, "VALIDATION_ERROR", `欄位格式不正確（影片最長 ${MAX_AD_SEC} 秒）`);
  }

  const ad = await prisma.ad.create({
    data: { ...parsed.data, videoFile: req.file.filename },
  });
  res.status(201).json(toAdminDTO(ad));
});

// 修改：上架 / 下架、贊助商名稱、標語
router.patch("/:id", async (req, res) => {
  const data = z.object({
    active: z.boolean().optional(),
    sponsor: z.string().trim().min(1).max(50).optional(),
    slogan: z.string().trim().max(100).optional(),
  }).parse(req.body);
  const ad = await prisma.ad.update({ where: { id: Number(req.params.id) }, data });
  res.json(toAdminDTO(ad));
});

// 刪除：只能刪從來沒播過的；播過的有紀錄連著，請改成下架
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
