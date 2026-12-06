import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Test data for local development only: a streamer, seven viewers and watch sessions that
// exercise the audience statistics. Every account uses the password 123456.
async function main() {
  const passwordHash = await bcrypt.hash("123456", 10);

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

  // Seven viewers covering every age group and six countries, so the top-five country list
  // has an OTHERS bucket.
  const viewerProfiles = [
    ["MALE", 2010, "TW"],
    ["FEMALE", 2004, "TW"],
    ["FEMALE", 1998, "JP"],
    ["OTHER", 1988, "KR"],
    ["UNDISCLOSED", 1975, "US"],
    ["MALE", 2003, "HK"],
    ["FEMALE", 2000, "SG"],
  ].map(([gender, birthYear, country], i) => ({
    username: `viewer${i + 1}`,
    displayName: `觀眾${i + 1}`,
    gender,
    birthYear,
    country,
  }));

  const viewers = [];
  for (const v of viewerProfiles) {
    const user = await prisma.user.upsert({
      where: { username: v.username },
      update: {},
      create: { ...v, passwordHash },
    });
    viewers.push(user);
  }

  const stream = await prisma.stream.create({
    data: { hostId: host.id, title: "粉絲統計測試台", status: "ENDED", endedAt: new Date() },
  });

  const now = Date.now();
  const tenDaysAgo = new Date(now - 10 * 24 * 60 * 60 * 1000);

  // viewer1-5 watched within the last 7 days and viewer6-7 ten days ago, so the 7-day view
  // shows 5 viewers and the 30-day view shows 7. viewer1 joins twice (must be counted once),
  // plus two guest sessions.
  await prisma.watchSession.createMany({
    data: [
      ...viewers.slice(0, 5).map((u) => ({
        streamId: stream.id,
        userId: u.id,
        identity: `viewer-${u.id}-seed`,
      })),
      { streamId: stream.id, userId: viewers[0].id, identity: `viewer-${viewers[0].id}-dup` },
      ...viewers.slice(5).map((u) => ({
        streamId: stream.id,
        userId: u.id,
        identity: `viewer-${u.id}-old`,
        joinedAt: tenDaysAgo,
      })),
      { streamId: stream.id, userId: null, identity: "guest-seed0001" },
      { streamId: stream.id, userId: null, identity: "guest-seed0002" },
    ],
  });

  console.log("Seed complete: streamer1, viewer1-7 and watch sessions created.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
