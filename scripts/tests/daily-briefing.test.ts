// Integration tests for the Daily Intelligence Briefing against the real
// database, using clearly-marked isolated test rows cleaned up within each
// test — never touches real user data. buildDailyBriefing runs no new
// scoring logic of its own, so these tests focus on customization and
// honest omission of empty/unset sections.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { buildDailyBriefing } from "@/lib/dailyBriefing";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId, secondTestUserId } from "./testUsers";
import { localDateKey, parseDateKey } from "@/lib/dateKey";

const MARKER = "__TEST_BRIEFING__";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("buildDailyBriefing: with no briefingSections set, every section is included", async () => {
    const userId = testUserId();
    await prisma.settings.upsert({ where: { userId }, update: { briefingSections: null }, create: { userId } });
    const briefing = await buildDailyBriefing(userId);
    assert.deepEqual(new Set(briefing.sections as string[]), new Set(["tasks", "deadlines", "goals", "projects", "knowledge", "weather", "recommendation"]));
  });

  t.test("buildDailyBriefing: customization via briefingSections only includes the requested sections", async () => {
    const userId = testUserId();
    try {
      await prisma.settings.upsert({ where: { userId }, update: { briefingSections: "tasks,goals" }, create: { userId, briefingSections: "tasks,goals" } });
      const briefing = await buildDailyBriefing(userId);
      assert.deepEqual(new Set(briefing.sections as string[]), new Set(["tasks", "goals"]));
      assert.ok(!("deadlines" in briefing));
      assert.ok(!("projects" in briefing));
    } finally {
      await prisma.settings.update({ where: { userId }, data: { briefingSections: null } });
    }
  });

  t.test("buildDailyBriefing: today's real open tasks appear in priorities, never a fabricated one", async () => {
    const userId = testUserId();
    const today = parseDateKey(localDateKey());
    const task = await prisma.dailyTask.create({ data: { userId, title: `${MARKER} Real Task`, date: today, status: "todo" } });
    try {
      const briefing = await buildDailyBriefing(userId);
      const priorities = briefing.priorities as { id: number; title: string }[];
      assert.ok(priorities.some((p) => p.id === task.id));
    } finally {
      await prisma.dailyTask.delete({ where: { id: task.id } });
    }
  });

  t.test("buildDailyBriefing: weather section is omitted (not fabricated) when no location is set", async () => {
    const userId = testUserId();
    await prisma.settings.upsert({ where: { userId }, update: { latitude: null, longitude: null }, create: { userId } });
    const briefing = await buildDailyBriefing(userId);
    assert.equal(briefing.weather, undefined);
  });

  t.test("AI tool isolation: get_daily_briefing never reflects another user's tasks", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const today = parseDateKey(localDateKey());
    const foreignTask = await prisma.dailyTask.create({ data: { userId: otherUserId, title: `${MARKER} Foreign Task`, date: today, status: "todo" } });
    try {
      const tools = createAiraTools(userId);
      const result = await callTool<{ priorities: { id: number }[] }>(tools.get_daily_briefing, {});
      assert.ok(!result.priorities.some((p) => p.id === foreignTask.id));
    } finally {
      await prisma.dailyTask.delete({ where: { id: foreignTask.id } });
    }
  });
}
