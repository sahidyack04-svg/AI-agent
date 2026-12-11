// Integration tests for the Weekly Personal Review against the real
// database, using clearly-marked isolated test rows cleaned up within each
// test — never touches real user data.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { weekStartOf, weekStartDateKey, computeWeeklyReviewData, generateWeeklyReview, saveWeeklyReviewCorrections } from "@/lib/weeklyReview";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_WEEKLY_REVIEW__";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("weekStartOf: always resolves to a Monday", () => {
    for (const d of [new Date("2026-12-11"), new Date("2026-12-07"), new Date("2026-01-01")]) {
      assert.equal(weekStartOf(d).getDay(), 1, `${d.toISOString()} must resolve to Monday`);
    }
  });

  t.test("weekStartOf: a date already on Monday returns that same date (midnight)", () => {
    const monday = new Date("2026-12-07T15:30:00"); // a real Monday
    const result = weekStartOf(monday);
    assert.equal(result.getDate(), 7);
    assert.equal(result.getHours(), 0);
  });

  t.test("computeWeeklyReviewData: detects a goal as 'progressed' only when it has a real completed task this week", async () => {
    const userId = testUserId();
    const weekStart = weekStartOf(new Date());
    const goal = await prisma.goal.create({ data: { userId, title: `${MARKER} Progressed Goal`, status: "active", category: "other" } });
    const task = await prisma.dailyTask.create({ data: { userId, goalId: goal.id, title: `${MARKER} task`, date: new Date(), status: "completed", completedAt: new Date() } });
    try {
      const data = await computeWeeklyReviewData(userId, weekStart);
      assert.ok(data.goalsProgressed.some((g) => g.id === goal.id), "a goal with a real completed task this week must be marked progressed");
    } finally {
      await prisma.dailyTask.delete({ where: { id: task.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
    }
  });

  t.test("computeWeeklyReviewData: a project with a real blocked task appears in projectsNeedingAttention", async () => {
    const userId = testUserId();
    const weekStart = weekStartOf(new Date());
    const project = await prisma.project.create({ data: { userId, name: `${MARKER} Attention Project`, status: "active" } });
    const task = await prisma.projectTask.create({ data: { userId, projectId: project.id, title: `${MARKER} blocked task`, status: "blocked", blockedReason: "waiting" } });
    try {
      const data = await computeWeeklyReviewData(userId, weekStart);
      assert.ok(data.projectsNeedingAttention.some((p) => p.id === project.id));
    } finally {
      await prisma.projectTask.delete({ where: { id: task.id } });
      await prisma.project.delete({ where: { id: project.id } });
    }
  });

  t.test("computeWeeklyReviewData: subjectsStudied sums real StudyLog minutes for this week only", async () => {
    const userId = testUserId();
    const weekStart = weekStartOf(new Date());
    const subject = await prisma.subject.create({ data: { userId, name: `${MARKER} Subject` } });
    const chapter = await prisma.chapter.create({ data: { userId, subjectId: subject.id, name: `${MARKER} Chapter` } });
    const log = await prisma.studyLog.create({ data: { userId, chapterId: chapter.id, date: new Date(), minutes: 45 } });
    try {
      const data = await computeWeeklyReviewData(userId, weekStart);
      const entry = data.subjectsStudied.find((s) => s.name === `${MARKER} Subject`);
      assert.equal(entry?.minutes, 45);
    } finally {
      await prisma.studyLog.delete({ where: { id: log.id } });
      await prisma.chapter.delete({ where: { id: chapter.id } });
      await prisma.subject.delete({ where: { id: subject.id } });
    }
  });

  t.test("generateWeeklyReview: upserts by week — regenerating never creates a duplicate row and preserves userCorrections", async () => {
    const userId = testUserId();
    const weekStart = weekStartOf(new Date());
    try {
      const first = await generateWeeklyReview(userId, weekStart);
      await saveWeeklyReviewCorrections(userId, first.weekStartDateKey, `${MARKER} my correction`);

      const second = await generateWeeklyReview(userId, weekStart);
      assert.equal(second.id, first.id, "the same calendar week must update the same row, never create a second one");
      assert.equal(second.userCorrections, `${MARKER} my correction`, "regenerating the summary must never wipe the user's own correction");

      const count = await prisma.weeklyReview.count({ where: { userId, weekStartDateKey: first.weekStartDateKey } });
      assert.equal(count, 1);
    } finally {
      await prisma.weeklyReview.deleteMany({ where: { userId, weekStartDateKey: weekStartDateKey(weekStart) } });
    }
  });

  t.test("saveWeeklyReviewCorrections: refuses to save a correction for a week that has no review yet", async () => {
    const userId = testUserId();
    const result = await saveWeeklyReviewCorrections(userId, "1999-01-04", `${MARKER} orphan correction`);
    assert.equal(result.ok, false);
  });

  t.test("saveWeeklyReviewCorrections: never affects another user's review for the same week", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const weekStart = weekStartOf(new Date());
    const key = weekStartDateKey(weekStart);
    try {
      await generateWeeklyReview(otherUserId, weekStart);
      const result = await saveWeeklyReviewCorrections(userId, key, `${MARKER} should not apply`);
      assert.equal(result.ok, false, "user A must never be able to write a correction onto a week that only user B has a review for");
    } finally {
      await prisma.weeklyReview.deleteMany({ where: { userId: otherUserId, weekStartDateKey: key } });
      await prisma.weeklyReview.deleteMany({ where: { userId, weekStartDateKey: key } });
    }
  });
}
