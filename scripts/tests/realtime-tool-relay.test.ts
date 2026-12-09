// Phase 9 — proves the realtime tool-call relay (the backend endpoint the
// browser calls when Gemini Live emits a function call) enforces the same
// ownership/validation guarantees as every other AIRA tool path: a
// cross-account id is rejected, a hallucinated tool name degrades cleanly,
// bad arguments are rejected, and a forged userId inside the model's own
// arguments has zero effect on which account's data gets touched.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { executeRealtimeTool } from "@/lib/realtimeToolRelay";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_REALTIME_RELAY__";

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("executeRealtimeTool: unknown tool name degrades cleanly instead of throwing", async () => {
    const result = await executeRealtimeTool(testUserId(), "not_a_real_tool", {});
    assert.equal(result.ok, false);
    assert.ok((result as { error: string }).error.includes("Unknown tool"));
  });

  t.test("executeRealtimeTool: invalid arguments are rejected at the validation boundary, not thrown", async () => {
    const result = await executeRealtimeTool(testUserId(), "complete_task", { taskId: "not-a-number" });
    assert.equal(result.ok, false);
  });

  t.test("executeRealtimeTool: a user can complete their own real task", async () => {
    const userId = testUserId();
    const task = await prisma.dailyTask.create({ data: { userId, title: `${MARKER} own task`, date: new Date(), status: "todo" } });
    try {
      const result = await executeRealtimeTool(userId, "complete_task", { taskId: task.id });
      assert.equal(result.ok, true);
      const refreshed = await prisma.dailyTask.findUnique({ where: { id: task.id } });
      assert.equal(refreshed?.status, "completed");
    } finally {
      await prisma.dailyTask.deleteMany({ where: { id: task.id } });
    }
  });

  t.test("executeRealtimeTool: a user can never complete another account's task via a real id", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    const taskB = await prisma.dailyTask.create({ data: { userId: userB, title: `${MARKER} B's task`, date: new Date(), status: "todo" } });
    try {
      const result = await executeRealtimeTool(userA, "complete_task", { taskId: taskB.id });
      assert.equal(result.ok, false, "user A must never be able to complete user B's task");
      const refreshed = await prisma.dailyTask.findUnique({ where: { id: taskB.id } });
      assert.equal(refreshed?.status, "todo", "user B's task must be untouched");
    } finally {
      await prisma.dailyTask.deleteMany({ where: { id: taskB.id } });
    }
  });

  t.test("executeRealtimeTool: a forged userId field inside the model's own arguments has zero effect", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    const result = await executeRealtimeTool(userA, "create_task", { title: `${MARKER} forged-owner attempt`, userId: userB });
    assert.equal(result.ok, true);
    try {
      const created = await prisma.dailyTask.findFirst({ where: { title: `${MARKER} forged-owner attempt` } });
      assert.ok(created, "the task must still have been created");
      assert.equal(created!.userId, userA, "the task must belong to the REAL caller (userA), never the forged userId in args");
    } finally {
      await prisma.dailyTask.deleteMany({ where: { title: `${MARKER} forged-owner attempt` } });
    }
  });
}
