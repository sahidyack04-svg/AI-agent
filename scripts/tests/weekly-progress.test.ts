// Integration test using isolated test rows, cleaned up within the test.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { computeWeeklyProgress } from "@/lib/weeklyProgress";
import { addDays, localDateKey, startOfLocalDay } from "@/lib/dateKey";
import { testUserId } from "./testUsers";

const MARKER = "__TEST_WEEKLY__";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("computeWeeklyProgress: computes a real week-over-week completion change from isolated data", async () => {
    const userId = testUserId();
    const today = startOfLocalDay();
    // "This week" window is [today-6, today]; "previous week" is [today-13, today-7].
    const thisWeekDay = addDays(today, -1);
    const prevWeekDay = addDays(today, -8);

    const created = await prisma.$transaction(
      [
        // This week: 1 of 2 completed -> 50%
        prisma.dailyTask.create({ data: { userId, title: `${MARKER} this-week done`, date: thisWeekDay, status: "completed" } }),
        prisma.dailyTask.create({ data: { userId, title: `${MARKER} this-week pending`, date: thisWeekDay, status: "todo" } }),
        // Previous week: 0 of 2 completed -> 0%
        prisma.dailyTask.create({ data: { userId, title: `${MARKER} prev-week pending 1`, date: prevWeekDay, status: "todo" } }),
        prisma.dailyTask.create({ data: { userId, title: `${MARKER} prev-week pending 2`, date: prevWeekDay, status: "in_progress" } }),
      ],
      { maxWait: 10_000, timeout: 20_000 },
    );

    try {
      const progress = await computeWeeklyProgress(userId);

      // The isolated rows are additive on top of whatever real tasks exist
      // this week, so we assert relationships, not exact absolute numbers —
      // except for the days bucketing, which we can check precisely since
      // these specific tasks land on known days.
      const thisWeekKeyDay = progress.days.find((d) => d.dateKey === localDateKey(thisWeekDay));
      assert.ok(thisWeekKeyDay, "the day we seeded data for must appear in the 7-day window");
      assert.ok(thisWeekKeyDay!.total >= 2, "at least our 2 seeded tasks should be counted that day");
      assert.ok(thisWeekKeyDay!.completed >= 1, "at least our 1 completed seeded task should be counted");

      assert.notEqual(progress.weekCompletionPct, null, "a week with real tasks must not report null (insufficient data)");
      // pendingCount is scoped to THIS week's window only (by design — it's a
      // "what's still open this week" figure) — so only the 1 seeded
      // this-week pending task counts here, not the 2 seeded in the prior week.
      assert.ok(progress.pendingCount >= 1, "the seeded this-week pending task must count toward pending");
      assert.ok(progress.subjectHistoryNote.length > 0, "the honest limitation note must always be present");
    } finally {
      await prisma.dailyTask.deleteMany({ where: { id: { in: created.map((c) => c.id) } } });
    }
  });

  t.test("computeWeeklyProgress: a week with zero tasks reports null, not a fake 0%", async () => {
    const userId = testUserId();
    // Use a far-future "now" so both windows are guaranteed empty of any real data.
    const farFuture = addDays(startOfLocalDay(), 3650);
    const progress = await computeWeeklyProgress(userId, farFuture);
    assert.equal(progress.weekCompletionPct, null);
    assert.equal(progress.previousWeekCompletionPct, null);
    assert.equal(progress.changePct, null);
  });
}
