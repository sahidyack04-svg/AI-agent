// Integration test against the real database, using clearly-marked isolated
// test rows that are created and deleted within this test only — never
// touches any real task.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { getOverdueTasks } from "@/lib/overdueTasks";
import { addDays, startOfLocalDay } from "@/lib/dateKey";
import { testUserId } from "./testUsers";

const MARKER = "__TEST_OVERDUE__";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("getOverdueTasks: finds only open tasks dated before today, with correct daysOverdue", async () => {
    const userId = testUserId();
    const today = startOfLocalDay();
    const twoDaysAgo = addDays(today, -2);
    const yesterday = addDays(today, -1);

    const [overdueOpen, overdueCompleted, overduePostponed, dueToday] = await prisma.$transaction(
      [
        prisma.dailyTask.create({ data: { userId, title: `${MARKER} open 2d`, date: twoDaysAgo, status: "todo" } }),
        prisma.dailyTask.create({ data: { userId, title: `${MARKER} completed yesterday`, date: yesterday, status: "completed" } }),
        prisma.dailyTask.create({ data: { userId, title: `${MARKER} postponed yesterday`, date: yesterday, status: "postponed" } }),
        prisma.dailyTask.create({ data: { userId, title: `${MARKER} due today`, date: today, status: "todo" } }),
      ],
      // Neon's serverless driver can take longer than Prisma's 5s default on
      // the first connection after the database has been idle.
      { maxWait: 10_000, timeout: 20_000 },
    );

    try {
      const overdue = await getOverdueTasks(userId);
      const testRows = overdue.filter((o) => o.title.startsWith(MARKER));

      assert.equal(testRows.length, 1, "only the genuinely-open past-due task should appear");
      assert.equal(testRows[0].id, overdueOpen.id);
      assert.equal(testRows[0].daysOverdue, 2);

      // Completed and postponed tasks from the past must NOT be flagged overdue —
      // completing/postponing is a deliberate state, not an oversight.
      assert.ok(!overdue.some((o) => o.id === overdueCompleted.id));
      assert.ok(!overdue.some((o) => o.id === overduePostponed.id));
      // A task merely due today (not yet past) must not be flagged overdue either.
      assert.ok(!overdue.some((o) => o.id === dueToday.id));
    } finally {
      await prisma.dailyTask.deleteMany({ where: { id: { in: [overdueOpen.id, overdueCompleted.id, overduePostponed.id, dueToday.id] } } });
    }
  });
}
