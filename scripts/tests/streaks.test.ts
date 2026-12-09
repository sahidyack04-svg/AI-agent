// Pure-function tests for streak math (no database access) plus real-DB
// tests for the dedup guarantees — one streak day per calendar day, and
// never resetting the longest streak.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { computeStreakFromDateKeys, recordQualifyingActivity, getStreakSummary } from "@/lib/streaks";
import { userDateKey } from "@/lib/dateKey";
import { testUserId } from "./testUsers";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("computeStreakFromDateKeys: 3 consecutive days ending today -> current streak 3", () => {
    const { current, longest, todayActive } = computeStreakFromDateKeys(["2026-11-27", "2026-11-28", "2026-11-29"], "2026-11-29");
    assert.equal(current, 3);
    assert.equal(longest, 3);
    assert.equal(todayActive, true);
  });

  t.test("computeStreakFromDateKeys: today has no activity yet, yesterday active -> streak still alive (pending today)", () => {
    const { current, todayActive } = computeStreakFromDateKeys(["2026-11-27", "2026-11-28"], "2026-11-29");
    assert.equal(current, 2, "streak counts the consecutive run ending yesterday, not zeroed out just because today hasn't happened yet");
    assert.equal(todayActive, false);
  });

  t.test("computeStreakFromDateKeys: a gap of a missed day breaks the current streak", () => {
    const { current } = computeStreakFromDateKeys(["2026-11-20", "2026-11-27", "2026-11-28", "2026-11-29"], "2026-11-29");
    assert.equal(current, 3, "the isolated Nov 20 day must not connect across the gap to the Nov 27-29 run");
  });

  t.test("computeStreakFromDateKeys: longest streak is preserved even after the current streak breaks", () => {
    // A 5-day run in the past, then a gap, then today with no activity at all.
    const { current, longest } = computeStreakFromDateKeys(["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"], "2026-11-29");
    assert.equal(current, 0, "current streak is genuinely broken — a long-past run must not count as 'current'");
    assert.equal(longest, 5, "the longest-ever run must still be reported, never reset to match the broken current streak");
  });

  t.test("computeStreakFromDateKeys: duplicate date keys never inflate the streak", () => {
    const { current, longest } = computeStreakFromDateKeys(["2026-11-29", "2026-11-29", "2026-11-29"], "2026-11-29");
    assert.equal(current, 1);
    assert.equal(longest, 1);
  });

  t.test("computeStreakFromDateKeys: never fabricates activity for days with no row", () => {
    const { current, longest, todayActive } = computeStreakFromDateKeys([], "2026-11-29");
    assert.equal(current, 0);
    assert.equal(longest, 0);
    assert.equal(todayActive, false);
  });

  t.test("userDateKey: an unrecognized timezone string falls back to server-local rather than throwing", () => {
    const now = new Date(2026, 10, 29, 12, 0, 0);
    assert.doesNotThrow(() => userDateKey(now, "Not/ARealTimezone"));
    assert.equal(userDateKey(now, "Not/ARealTimezone"), userDateKey(now, null));
  });

  t.test("recordQualifyingActivity: two qualifying activities on the same real day create only ONE DailyActivity row", async () => {
    const userId = testUserId();
    try {
      await recordQualifyingActivity(userId, "task");
      await recordQualifyingActivity(userId, "study_log");
      const todayKey = userDateKey(new Date(), null);
      const count = await prisma.dailyActivity.count({ where: { userId, dateKey: todayKey } });
      assert.equal(count, 1, "the unique (userId, dateKey) constraint must prevent a second row for the same calendar day");
    } finally {
      await prisma.dailyActivity.deleteMany({ where: { userId } });
    }
  });

  t.test("getStreakSummary: a fresh user with no activity ever shows zero streaks, not fabricated numbers", async () => {
    const userId = testUserId();
    await prisma.dailyActivity.deleteMany({ where: { userId } });
    const summary = await getStreakSummary(userId);
    assert.equal(summary.currentStreak, 0);
    assert.equal(summary.longestStreak, 0);
    assert.equal(summary.todayActive, false);
    assert.equal(summary.weekly.length, 7);
  });
}
