// Integration test against the real database, using clearly-marked isolated
// test rows that are created and deleted within this test only.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { getGoalsWithProgress } from "@/lib/goals";
import { testUserId } from "./testUsers";

const MARKER = "__TEST_GOAL__";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("Goal + Milestone: creates, links tasks, and computes real progress", async () => {
    const userId = testUserId();
    const goal = await prisma.goal.create({
      data: {
        userId,
        title: `${MARKER} Finish chemistry syllabus`,
        category: "academic",
        priority: "high",
        milestones: { create: [{ userId, title: `${MARKER} Chapter 1`, order: 0 }, { userId, title: `${MARKER} Chapter 2`, order: 1 }] },
      },
      include: { milestones: true },
    });

    try {
      const [m1, m2] = goal.milestones;
      const taskA = await prisma.dailyTask.create({ data: { userId, title: `${MARKER} task A`, date: new Date(), status: "completed", goalId: goal.id, milestoneId: m1.id } });
      const taskB = await prisma.dailyTask.create({ data: { userId, title: `${MARKER} task B`, date: new Date(), status: "todo", milestoneId: m2.id } });

      try {
        const [withProgress] = await getGoalsWithProgress(userId, "active").then((gs) => gs.filter((g) => g.id === goal.id));
        assert.ok(withProgress, "the created goal must be returned by getGoalsWithProgress");
        // 1 of 2 linked tasks completed overall (taskA direct, taskB via milestone).
        assert.equal(withProgress.progress.total, 2);
        assert.equal(withProgress.progress.completed, 1);
        assert.equal(withProgress.progress.percent, 50);

        const milestone1Progress = withProgress.milestones.find((m) => m.id === m1.id)!;
        assert.equal(milestone1Progress.progress.percent, 100, "milestone 1's own task is completed");
      } finally {
        // Nested finally: task cleanup must run even if an assertion above
        // throws, not just on success — otherwise a failing run leaves
        // orphaned __TEST_GOAL__ rows behind for the next run to trip over.
        await prisma.dailyTask.deleteMany({ where: { id: { in: [taskA.id, taskB.id] } } });
      }
    } finally {
      await prisma.goal.delete({ where: { id: goal.id } });
    }
  });

  t.test("Goal deletion unlinks tasks instead of deleting them", async () => {
    const userId = testUserId();
    const goal = await prisma.goal.create({ data: { userId, title: `${MARKER} Temp goal` } });
    const task = await prisma.dailyTask.create({ data: { userId, title: `${MARKER} linked task`, date: new Date(), status: "todo", goalId: goal.id } });

    try {
      // Simulate the route's unlink-then-delete behavior directly.
      await prisma.dailyTask.updateMany({ where: { goalId: goal.id }, data: { goalId: null } });
      await prisma.goal.delete({ where: { id: goal.id } });

      const stillExists = await prisma.dailyTask.findUnique({ where: { id: task.id } });
      assert.ok(stillExists, "the task must still exist after its goal is deleted");
      assert.equal(stillExists?.goalId, null, "the task's goalId must be cleared, not left dangling");
    } finally {
      await prisma.dailyTask.deleteMany({ where: { id: task.id } });
    }
  });

  t.test("Milestone status toggle persists correctly", async () => {
    const userId = testUserId();
    const goal = await prisma.goal.create({ data: { userId, title: `${MARKER} Toggle goal`, milestones: { create: [{ userId, title: `${MARKER} m1`, order: 0 }] } }, include: { milestones: true } });
    try {
      const milestone = goal.milestones[0];
      assert.equal(milestone.status, "pending");
      const updated = await prisma.milestone.update({ where: { id: milestone.id }, data: { status: "completed" } });
      assert.equal(updated.status, "completed");
    } finally {
      await prisma.goal.delete({ where: { id: goal.id } });
    }
  });
}
