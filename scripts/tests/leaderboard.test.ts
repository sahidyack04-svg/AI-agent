// Real-DB tests for the leaderboard's anti-abuse guarantees: duplicate point
// awards are impossible (unique sourceType+sourceId), a daily cap bounds the
// "create and complete trivial tasks forever" farming loop, and only
// opted-in members ever appear in the public results.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { awardLeaderboardPoints, getLeaderboard, LEADERBOARD_POINTS } from "@/lib/leaderboard";
import { testUserId, secondTestUserId } from "./testUsers";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("awardLeaderboardPoints: the same completed row can only ever earn points once", async () => {
    const userId = testUserId();
    try {
      await awardLeaderboardPoints(userId, "task_completed", "DailyTask", 999001);
      await awardLeaderboardPoints(userId, "task_completed", "DailyTask", 999001); // retry/re-sync of the SAME task
      const count = await prisma.leaderboardEvent.count({ where: { sourceType: "DailyTask", sourceId: 999001 } });
      assert.equal(count, 1, "the (sourceType, sourceId) unique constraint must block a second award for the identical completion");
    } finally {
      await prisma.leaderboardEvent.deleteMany({ where: { sourceType: "DailyTask", sourceId: 999001 } });
    }
  });

  t.test("awardLeaderboardPoints: a genuinely different completion still earns its own points", async () => {
    const userId = testUserId();
    try {
      await awardLeaderboardPoints(userId, "task_completed", "DailyTask", 999002);
      await awardLeaderboardPoints(userId, "task_completed", "DailyTask", 999003);
      const events = await prisma.leaderboardEvent.findMany({ where: { sourceType: "DailyTask", sourceId: { in: [999002, 999003] } } });
      assert.equal(events.length, 2);
      assert.ok(events.every((e) => e.points === LEADERBOARD_POINTS.task_completed));
    } finally {
      await prisma.leaderboardEvent.deleteMany({ where: { sourceType: "DailyTask", sourceId: { in: [999002, 999003] } } });
    }
  });

  t.test("awardLeaderboardPoints: a daily cap bounds repeated same-kind awards (anti-farming), not an error", async () => {
    const userId = testUserId();
    const ids = [999010, 999011, 999012, 999013, 999014, 999015, 999016]; // 7 attempts, cap is 5
    try {
      for (const id of ids) await awardLeaderboardPoints(userId, "task_completed", "DailyTask", id);
      const count = await prisma.leaderboardEvent.count({ where: { sourceType: "DailyTask", sourceId: { in: ids } } });
      assert.equal(count, 5, "no more than the documented daily cap of same-kind events should be awarded in one day");
    } finally {
      await prisma.leaderboardEvent.deleteMany({ where: { sourceType: "DailyTask", sourceId: { in: ids } } });
    }
  });

  t.test("getLeaderboard: a member who has NOT opted in never appears, even with real points", async () => {
    const userId = testUserId();
    await prisma.settings.upsert({ where: { userId }, update: { leaderboardOptIn: false }, create: { userId, leaderboardOptIn: false } });
    try {
      await awardLeaderboardPoints(userId, "task_completed", "DailyTask", 999020);
      const rows = await getLeaderboard("all_time");
      assert.ok(!rows.some((r) => r.userId === userId), "an opted-out member's real points must never surface on the public leaderboard");
    } finally {
      await prisma.leaderboardEvent.deleteMany({ where: { sourceType: "DailyTask", sourceId: 999020 } });
    }
  });

  t.test("getLeaderboard: opting in makes a member's real points visible, scoped correctly per user", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    await prisma.settings.upsert({ where: { userId: userA }, update: { leaderboardOptIn: true }, create: { userId: userA, leaderboardOptIn: true } });
    await prisma.settings.upsert({ where: { userId: userB }, update: { leaderboardOptIn: false }, create: { userId: userB, leaderboardOptIn: false } });
    try {
      await awardLeaderboardPoints(userA, "goal_completed", "Milestone", 999030);
      const rows = await getLeaderboard("all_time");
      const rowA = rows.find((r) => r.userId === userA);
      assert.ok(rowA, "the opted-in member must appear");
      assert.ok(rowA!.points >= LEADERBOARD_POINTS.goal_completed);
      assert.ok(!rows.some((r) => r.userId === userB), "the opted-out member must still not appear");
    } finally {
      await prisma.leaderboardEvent.deleteMany({ where: { sourceType: "Milestone", sourceId: 999030 } });
      await prisma.settings.update({ where: { userId: userA }, data: { leaderboardOptIn: false } }).catch(() => {});
    }
  });
}
