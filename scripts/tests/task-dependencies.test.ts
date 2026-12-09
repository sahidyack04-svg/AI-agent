// Integration test against the real database, using isolated test rows.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId } from "./testUsers";

const MARKER = "__TEST_DEPS__";

// Test-only helper: AI SDK's `execute` type signature takes a second
// (toolCallId/messages/...) options argument and allows an AsyncIterable
// streaming return — neither applies to how these tools are actually used
// (plain object results, called directly here for white-box testing), so a
// narrow cast keeps the test readable without fighting the SDK's generics.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("Task dependency: depends-on and blocks are correctly reported both directions", async () => {
    const userId = testUserId();
    const tools = createAiraTools(userId);
    const prerequisite = await prisma.dailyTask.create({ data: { userId, title: `${MARKER} write outline`, date: new Date(), status: "todo" } });
    const dependent = await prisma.dailyTask.create({
      data: { userId, title: `${MARKER} write report`, date: new Date(), status: "todo", dependsOnTaskId: prerequisite.id },
    });

    try {
      const depsResult = await callTool<{ ok: boolean; dependsOn?: { id: number } | null }>(tools.get_task_dependencies, { taskId: dependent.id });
      assert.equal(depsResult.ok, true);
      assert.equal(depsResult.dependsOn?.id, prerequisite.id);

      const blocksResult = await callTool<{ ok: boolean; blocks?: { id: number }[] }>(tools.get_task_dependencies, { taskId: prerequisite.id });
      assert.equal(blocksResult.ok, true);
      assert.ok(blocksResult.blocks?.some((b) => b.id === dependent.id), "the prerequisite must list the dependent task as blocked");
    } finally {
      await prisma.dailyTask.deleteMany({ where: { title: { startsWith: MARKER } } });
    }
  });

  t.test("update_task_priority: rejects an id that doesn't exist, never silently succeeds", async () => {
    const tools = createAiraTools(testUserId());
    const result = await callTool<{ ok: boolean }>(tools.update_task_priority, { taskId: 999_999_999, priority: "high" });
    assert.equal(result.ok, false);
  });

  t.test("save_confirmed_plan: rejects invented task ids instead of applying a partial/fake plan", async () => {
    const userId = testUserId();
    const tools = createAiraTools(userId);
    const real = await prisma.dailyTask.create({ data: { userId, title: `${MARKER} real task`, date: new Date(), status: "todo" } });
    try {
      const result = await callTool<{ ok: boolean }>(tools.save_confirmed_plan, { task_order: [real.id, 999_999_999] });
      assert.equal(result.ok, false, "must reject the whole plan when any id is fake, not silently apply the valid part");
    } finally {
      await prisma.dailyTask.deleteMany({ where: { id: real.id } });
    }
  });
}
