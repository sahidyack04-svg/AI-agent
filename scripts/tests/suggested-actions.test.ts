// Integration tests for the Context-to-Action Engine against the real
// database, using clearly-marked isolated test rows cleaned up within each
// test — never touches real user data. These tests confirm the engine runs
// NO recommendation logic of its own — it only wraps real signals from
// goals.ts/projects.ts into persisted, dismissible suggestions.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { generateSuggestions, getPendingSuggestions, respondToSuggestion } from "@/lib/suggestedActions";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_SUGGEST__";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("generateSuggestions: suggests breaking down a real goal that has zero milestones", async () => {
    const userId = testUserId();
    const goal = await prisma.goal.create({ data: { userId, title: `${MARKER} No Milestones Goal`, status: "active", category: "other" } });
    try {
      await generateSuggestions(userId);
      const row = await prisma.suggestedAction.findUnique({
        where: { userId_kind_sourceType_sourceId: { userId, kind: "propose_milestones", sourceType: "goal", sourceId: goal.id } },
      });
      assert.ok(row, "a goal with no milestones must generate a propose_milestones suggestion");
      assert.equal(row?.status, "pending");
    } finally {
      await prisma.suggestedAction.deleteMany({ where: { userId, sourceType: "goal", sourceId: goal.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
    }
  });

  t.test("generateSuggestions: suggests unblocking a project with a real blocked task", async () => {
    const userId = testUserId();
    const project = await prisma.project.create({ data: { userId, name: `${MARKER} Blocked Project`, status: "active" } });
    const task = await prisma.projectTask.create({ data: { userId, projectId: project.id, title: "blocked", status: "blocked", blockedReason: "waiting" } });
    try {
      await generateSuggestions(userId);
      const row = await prisma.suggestedAction.findUnique({
        where: { userId_kind_sourceType_sourceId: { userId, kind: "unblock_project", sourceType: "project", sourceId: project.id } },
      });
      assert.ok(row, "a project with a real blocked task must generate an unblock_project suggestion");
    } finally {
      await prisma.suggestedAction.deleteMany({ where: { userId, sourceType: "project", sourceId: project.id } });
      await prisma.projectTask.delete({ where: { id: task.id } });
      await prisma.project.delete({ where: { id: project.id } });
    }
  });

  t.test("generateSuggestions: a dismissed suggestion is never recreated on a later run", async () => {
    const userId = testUserId();
    const goal = await prisma.goal.create({ data: { userId, title: `${MARKER} Dismiss Test Goal`, status: "active", category: "other" } });
    try {
      await generateSuggestions(userId);
      const row = await prisma.suggestedAction.findUniqueOrThrow({
        where: { userId_kind_sourceType_sourceId: { userId, kind: "propose_milestones", sourceType: "goal", sourceId: goal.id } },
      });
      const dismissed = await respondToSuggestion(userId, row.id, "dismissed");
      assert.equal(dismissed, true);

      await generateSuggestions(userId);
      const after = await prisma.suggestedAction.findMany({ where: { userId, kind: "propose_milestones", sourceType: "goal", sourceId: goal.id } });
      assert.equal(after.length, 1, "still only one row");
      assert.equal(after[0].status, "dismissed", "a dismissed suggestion must never be recreated as pending");

      const pending = await getPendingSuggestions(userId);
      assert.ok(!pending.some((s) => s.id === row.id), "a dismissed suggestion must never appear in the pending list");
    } finally {
      await prisma.suggestedAction.deleteMany({ where: { userId, sourceType: "goal", sourceId: goal.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
    }
  });

  t.test("respondToSuggestion: never affects another user's suggestion", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const goal = await prisma.goal.create({ data: { userId: otherUserId, title: `${MARKER} Other User Goal`, status: "active", category: "other" } });
    try {
      await generateSuggestions(otherUserId);
      const row = await prisma.suggestedAction.findUniqueOrThrow({
        where: { userId_kind_sourceType_sourceId: { userId: otherUserId, kind: "propose_milestones", sourceType: "goal", sourceId: goal.id } },
      });
      const result = await respondToSuggestion(userId, row.id, "accepted");
      assert.equal(result, false, "a different user must never be able to respond to this suggestion");

      const stillPending = await prisma.suggestedAction.findUnique({ where: { id: row.id } });
      assert.equal(stillPending?.status, "pending");
    } finally {
      await prisma.suggestedAction.deleteMany({ where: { userId: otherUserId, sourceType: "goal", sourceId: goal.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
    }
  });

  t.test("AI tool: get_suggested_actions only ever returns this user's own pending suggestions", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const goal = await prisma.goal.create({ data: { userId: otherUserId, title: `${MARKER} Isolation Goal`, status: "active", category: "other" } });
    try {
      await generateSuggestions(otherUserId);
      const tools = createAiraTools(userId);
      const result = await callTool<{ suggestions: { sourceType: string; sourceId: number }[] }>(tools.get_suggested_actions, {});
      assert.ok(!result.suggestions.some((s) => s.sourceType === "goal" && s.sourceId === goal.id), "must never surface another user's suggestion");
    } finally {
      await prisma.suggestedAction.deleteMany({ where: { userId: otherUserId, sourceType: "goal", sourceId: goal.id } });
      await prisma.goal.delete({ where: { id: goal.id } });
    }
  });
}
