// Pure-function tests — no database access, so these run instantly and
// cover the date-boundary edge cases (midnight, month/year rollover) that
// are easy to get wrong and hard to notice by eye.
import assert from "node:assert/strict";
import { daysOverdue } from "@/lib/overdueTasks";
import { relativeDayLabel, resolveRelativeDate, nextWeekday } from "@/lib/relativeDay";
import { bucketByDay, completionPct } from "@/lib/weeklyProgress";
import { classifyRecommendation } from "@/lib/studyRecommendation";
import type { WeaknessNode } from "@/lib/weakness";

export function run(t: { test: (name: string, fn: () => void) => void }) {
  t.test("daysOverdue: task from yesterday is 1 day overdue", () => {
    assert.equal(daysOverdue(new Date(2026, 10, 23), new Date(2026, 10, 24)), 1);
  });

  t.test("daysOverdue: task due today is 0 (not overdue)", () => {
    assert.equal(daysOverdue(new Date(2026, 10, 24, 3, 0), new Date(2026, 10, 24, 22, 0)), 0);
  });

  t.test("daysOverdue: crosses a month boundary correctly", () => {
    // Oct 30 -> Nov 2 is 3 days, even though the month changed.
    assert.equal(daysOverdue(new Date(2026, 9, 30), new Date(2026, 10, 2)), 3);
  });

  t.test("daysOverdue: crosses a year boundary correctly", () => {
    // Dec 30, 2026 -> Jan 2, 2027 is 3 days.
    assert.equal(daysOverdue(new Date(2026, 11, 30), new Date(2027, 0, 2)), 3);
  });

  t.test("daysOverdue: time-of-day never affects the whole-day count", () => {
    const a = daysOverdue(new Date(2026, 10, 20, 23, 59), new Date(2026, 10, 24, 0, 1));
    assert.equal(a, 4);
  });

  t.test("relativeDayLabel: today/tomorrow/day-after-tomorrow/overdue boundaries", () => {
    const now = new Date(2026, 10, 24, 12, 0);
    assert.equal(relativeDayLabel(new Date(2026, 10, 24, 1, 0), now), "Today");
    assert.equal(relativeDayLabel(new Date(2026, 10, 25), now), "Tomorrow");
    assert.equal(relativeDayLabel(new Date(2026, 10, 26), now), "Day after tomorrow");
    assert.equal(relativeDayLabel(new Date(2026, 10, 23), now), "Overdue");
    assert.equal(relativeDayLabel(new Date(2026, 10, 30), now), "Due in 6 days");
  });

  t.test("resolveRelativeDate: relative_days=2 never collapses to tomorrow", () => {
    const now = new Date(2026, 10, 23, 15, 0);
    const resolved = resolveRelativeDate(now, { relativeDays: 2 });
    assert.equal(resolved.getFullYear(), 2026);
    assert.equal(resolved.getMonth(), 10);
    assert.equal(resolved.getDate(), 25); // day after tomorrow from the 23rd, not the 24th
  });

  t.test("resolveRelativeDate: specific_date overrides relative_days", () => {
    const resolved = resolveRelativeDate(new Date(2026, 10, 23), { relativeDays: 1, specificDate: "2026-12-25" });
    assert.equal(resolved.getMonth(), 11);
    assert.equal(resolved.getDate(), 25);
  });

  t.test("nextWeekday: 'Friday' said on a Friday means NEXT Friday, not today", () => {
    const fridayNow = new Date(2026, 10, 27); // a Friday
    assert.equal(fridayNow.getDay(), 5, "test setup sanity check: Nov 27 2026 must be a Friday");
    const resolved = nextWeekday(fridayNow, "friday")!;
    assert.equal(resolved.getDate(), 4); // Dec 4, the following Friday
    assert.equal(resolved.getMonth(), 11);
  });

  t.test("nextWeekday: unrecognized name returns null, never guesses", () => {
    assert.equal(nextWeekday(new Date(), "someday"), null);
  });

  t.test("bucketByDay: buckets tasks into exactly 7 days with correct counts", () => {
    const weekStart = new Date(2026, 10, 18);
    const tasks = [
      { date: new Date(2026, 10, 18), status: "completed" },
      { date: new Date(2026, 10, 18), status: "todo" },
      { date: new Date(2026, 10, 20), status: "completed" },
    ];
    const days = bucketByDay(tasks, weekStart);
    assert.equal(days.length, 7);
    assert.deepEqual(days[0], { dateKey: "2026-11-18", label: days[0].label, completed: 1, total: 2 });
    assert.deepEqual(days[2].completed, 1);
    assert.equal(days[6].total, 0);
  });

  t.test("completionPct: distinguishes 'no data' (null) from a real 0%", () => {
    assert.equal(completionPct([]), null);
    assert.equal(completionPct([{ date: new Date(), status: "todo" }]), 0);
    assert.equal(completionPct([{ date: new Date(), status: "completed" }]), 100);
  });

  t.test("classifyRecommendation: urgent when exam is within the 14-day window", () => {
    const node: WeaknessNode = {
      subjectId: 1, subjectName: "Physics", chapterId: 1, chapterName: "Optics", topicId: null, topicName: null,
      status: "weak", accuracy: 0.4, attempts: 5, testScoreAvg: null, testScoreCount: 0,
    };
    const rec = classifyRecommendation(node, 5);
    assert.equal(rec.urgency, "urgent");
    assert.match(rec.reason, /5 days/);
  });

  t.test("classifyRecommendation: suggested (not urgent) when no exam or exam is far away", () => {
    const node: WeaknessNode = {
      subjectId: 1, subjectName: "Physics", chapterId: 1, chapterName: "Optics", topicId: null, topicName: null,
      status: "weak", accuracy: 0.4, attempts: 5, testScoreAvg: null, testScoreCount: 0,
    };
    assert.equal(classifyRecommendation(node, null).urgency, "suggested");
    assert.equal(classifyRecommendation(node, 30).urgency, "suggested");
  });

  t.test("classifyRecommendation: reason text never invents numbers not in the input", () => {
    const node: WeaknessNode = {
      subjectId: 1, subjectName: "Chemistry", chapterId: 2, chapterName: "Bonding", topicId: null, topicName: null,
      status: "weak", accuracy: 0.5, attempts: 4, testScoreAvg: null, testScoreCount: 0,
    };
    const rec = classifyRecommendation(node, null);
    assert.match(rec.reason, /50% accuracy over 4 practice question/);
  });
}
