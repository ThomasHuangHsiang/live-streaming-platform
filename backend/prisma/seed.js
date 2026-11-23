import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("123456", 10);

  // 1. 建立或取得測試主播 streamer1
  const host = await prisma.user.upsert({
    where: { username: "streamer1" },
    update: {},
    create: {
      username: "streamer1",
      passwordHash,
      displayName: "主播一號",
      gender: "MALE",
      birthYear: 2002,
      country: "TW",
    },
  });

  // 2. 建立 7 位背景不同的觀眾（刻意放 6 個不同國家，測試 OTHERS 合併）
  const viewerProfiles = [
    { username: "viewer1", displayName: "觀眾1", gender: "MALE", birthYear: 2010, country: "TW" },        // UNDER_18
    { username: "viewer2", displayName: "觀眾2", gender: "FEMALE", birthYear: 2004, country: "TW" },      // 18_24
    { username: "viewer3", displayName: "觀眾3", gender: "FEMALE", birthYear: 1998, country: "JP" },      // 25_34
    { username: "viewer4", displayName: "觀眾4", gender: "OTHER", birthYear: 1988, country: "KR" },       // 35_44
    { username: "viewer5", displayName: "觀眾5", gender: "UNDISCLOSED", birthYear: 1975, country: "US" }, // 45_PLUS
    { username: "viewer6", displayName: "觀眾6", gender: "MALE", birthYear: 2003, country: "HK" },        // 18_24
    { username: "viewer7", displayName: "觀眾7", gender: "FEMALE", birthYear: 2000, country: "SG" },      // 25_34（第 6 個國家）
  ];

  const viewers = [];
  for (const v of viewerProfiles) {
    const user = await prisma.user.upsert({
      where: { username: v.username },
      update: {},
      create: { ...v, passwordHash },
    });
    viewers.push(user);
  }

  // 3. 幫 streamer1 建一場已結束的直播
  const stream = await prisma.stream.create({
    data: { hostId: host.id, title: "粉絲統計測試台", status: "ENDED", endedAt: new Date() },
  });

  const now = Date.now();
  const tenDaysAgo = new Date(now - 10 * 24 * 60 * 60 * 1000);

  // 4. 建立 WatchSession：前 5 人在 7 天內、後 2 人在 10 天前、viewer1 重複進場 1 次、訪客 2 人次
  await prisma.watchSession.createMany({
    data: [
      ...viewers.slice(0, 5).map((u) => ({
        streamId: stream.id,
        userId: u.id,
        identity: `viewer-${u.id}-seed`,
      })),
      // viewer1 重複看一次（應該去重，不算 2 人）
      { streamId: stream.id, userId: viewers[0].id, identity: `viewer-${viewers[0].id}-dup` },
      // viewer6、viewer7 設在 10 天前（測 days=7 只有 5 人、days=30 有 7 人）
      ...viewers.slice(5).map((u) => ({
        streamId: stream.id,
        userId: u.id,
        identity: `viewer-${u.id}-old`,
        joinedAt: tenDaysAgo,
      })),
      // 2 筆訪客紀錄（userId 為 null）
      { streamId: stream.id, userId: null, identity: "guest-seed0001" },
      { streamId: stream.id, userId: null, identity: "guest-seed0002" },
    ],
  });

  console.log("Seed 完成：已建立 streamer1、7 位觀眾與 WatchSession");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());