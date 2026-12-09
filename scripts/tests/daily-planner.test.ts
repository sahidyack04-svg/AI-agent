import assert from "node:assert/strict";
import { proposeDailyPlan, type SuggestableTask } from "@/lib/dailyPlanning";

function task(id: number, overrides: Partial<SuggestableTask> = {}): SuggestableTask {
  return { id, title: `Task ${id}`, priority: "medium", dueTime: null, estimatedMinutes: 30, ...overrides };
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("proposeDailyPlan: no tasks -> empty plan, clear message, never fabricates a schedule", () => {
    const plan = proposeDailyPlan([], 120, 0);
    assert.equal(plan.entries.length, 0);
    assert.ok(plan.message.length > 0);
  });

  t.test("proposeDailyPlan: zero available minutes -> everything unscheduled", () => {
    const plan = proposeDailyPlan([task(1)], 0, 0);
    assert.deepEqual(plan.unscheduledTaskIds, [1]);
    assert.equal(plan.entries.length, 0);
  });

  t.test("proposeDailyPlan: never allocates more than the available time budget", () => {
    const tasks = [task(1, { estimatedMinutes: 60 }), task(2, { estimatedMinutes: 60 }), task(3, { estimatedMinutes: 60 })];
    const plan = proposeDailyPlan(tasks, 100, 0); // only room for ~1.5 tasks
    assert.ok(plan.totalAllocatedMinutes <= 100, `allocated ${plan.totalAllocatedMinutes} must not exceed the 100-minute budget`);
    assert.ok(plan.unscheduledTaskIds.length > 0, "at least one task must not fit");
  });

  t.test("proposeDailyPlan: higher priority tasks are scheduled before lower priority ones", () => {
    const tasks = [task(1, { priority: "low" }), task(2, { priority: "high" })];
    const plan = proposeDailyPlan(tasks, 120, 0);
    const entry1 = plan.entries.find((e) => e.taskId === 1)!;
    const entry2 = plan.entries.find((e) => e.taskId === 2)!;
    assert.ok(entry2.startMinute < entry1.startMinute, "the high-priority task must start earlier");
  });

  t.test("proposeDailyPlan: a fixed dueTime commitment is never double-booked with another task", () => {
    // "now" is 9:00 (540 min of day). A task is due at 10:00 (600).
    const fixed = task(1, { dueTime: "10:00", estimatedMinutes: 30 });
    const flexible = task(2, { estimatedMinutes: 90 });
    const plan = proposeDailyPlan([fixed, flexible], 180, 540);

    const fixedEntry = plan.entries.find((e) => e.taskId === 1)!;
    assert.equal(fixedEntry.startMinute, 600, "the fixed commitment must stay at its real clock time");

    // No two entries may overlap.
    const sorted = [...plan.entries].sort((a, b) => a.startMinute - b.startMinute);
    for (let i = 0; i < sorted.length - 1; i++) {
      const end = sorted[i].startMinute + sorted[i].durationMinutes;
      assert.ok(end <= sorted[i + 1].startMinute, `entry ${JSON.stringify(sorted[i])} overlaps the next entry`);
    }
  });

  t.test("proposeDailyPlan: inserts a break after a long continuous stretch of work", () => {
    // Two high-priority tasks scheduled first (60 + 60 = 120 min, past the
    // 90-min threshold), THEN a third task — the break check runs before
    // starting that third task, so this is the case guaranteed to trigger it.
    const tasks = [
      task(1, { priority: "high", estimatedMinutes: 60 }),
      task(2, { priority: "high", estimatedMinutes: 60 }),
      task(3, { priority: "medium", estimatedMinutes: 20 }),
    ];
    const plan = proposeDailyPlan(tasks, 240, 0);
    assert.ok(plan.entries.some((e) => e.isBreak), "a break must appear before starting a task once >90 continuous minutes have passed");
  });
}
