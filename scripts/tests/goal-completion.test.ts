import assert from "node:assert/strict";
import { computeGoalCompletion } from "@/lib/goals";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("computeGoalCompletion: zero linked tasks -> null, not a fake 0%", () => {
    const result = computeGoalCompletion([]);
    assert.equal(result.percent, null);
    assert.equal(result.total, 0);
  });

  t.test("computeGoalCompletion: all tasks completed -> 100%", () => {
    const result = computeGoalCompletion([{ status: "completed" }, { status: "completed" }]);
    assert.equal(result.percent, 100);
  });

  t.test("computeGoalCompletion: none completed -> real 0%, distinct from null", () => {
    const result = computeGoalCompletion([{ status: "todo" }, { status: "in_progress" }]);
    assert.equal(result.percent, 0);
    assert.notEqual(result.percent, null);
  });

  t.test("computeGoalCompletion: mixed statuses -> correct rounded percentage", () => {
    const result = computeGoalCompletion([{ status: "completed" }, { status: "todo" }, { status: "todo" }]);
    assert.equal(result.completed, 1);
    assert.equal(result.total, 3);
    assert.equal(result.percent, 33); // 1/3 rounded
  });

  t.test("computeGoalCompletion: postponed/other statuses count as not-completed, never invented as done", () => {
    const result = computeGoalCompletion([{ status: "postponed" }, { status: "completed" }]);
    assert.equal(result.percent, 50);
  });
}
