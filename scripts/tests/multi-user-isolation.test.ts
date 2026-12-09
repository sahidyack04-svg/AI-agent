// Phase 4 — proves data isolation between two distinct accounts using real
// DB rows under two real test users (never the production "Deeksha" account).
// Covers: same display name on separate accounts, cross-model data isolation,
// and AI tool ownership enforcement (a tool scoped to user A can never read
// or mutate a row owned by user B, even when given B's real row id).
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_ISOLATION__";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("two accounts may share the same display name without being confused", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();

    await prisma.settings.upsert({ where: { userId: userA }, update: { userName: "Alex" }, create: { userId: userA, userName: "Alex" } });
    await prisma.settings.upsert({ where: { userId: userB }, update: { userName: "Alex" }, create: { userId: userB, userName: "Alex" } });

    try {
      const [settingsA, settingsB] = await Promise.all([
        prisma.settings.findUnique({ where: { userId: userA } }),
        prisma.settings.findUnique({ where: { userId: userB } }),
      ]);
      assert.equal(settingsA?.userName, "Alex");
      assert.equal(settingsB?.userName, "Alex");
      assert.notEqual(settingsA?.id, settingsB?.id, "same display name must still be two distinct rows tied to two distinct userIds");
      assert.notEqual(settingsA?.userId, settingsB?.userId);
    } finally {
      await prisma.settings.updateMany({ where: { userId: { in: [userA, userB] } }, data: { userName: null } });
    }
  });

  t.test("DailyTask: a query scoped to user A never returns a row owned by user B", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    const taskA = await prisma.dailyTask.create({ data: { userId: userA, title: `${MARKER} A's task`, date: new Date(), status: "todo" } });
    const taskB = await prisma.dailyTask.create({ data: { userId: userB, title: `${MARKER} B's task`, date: new Date(), status: "todo" } });

    try {
      const visibleToA = await prisma.dailyTask.findMany({ where: { userId: userA, title: { startsWith: MARKER } } });
      assert.ok(visibleToA.some((t) => t.id === taskA.id), "user A must see their own task");
      assert.ok(!visibleToA.some((t) => t.id === taskB.id), "user A must never see user B's task");
    } finally {
      await prisma.dailyTask.deleteMany({ where: { id: { in: [taskA.id, taskB.id] } } });
    }
  });

  t.test("Reminder, MemoryEntry, Goal, Conversation: each isolated per user", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();

    const [reminderA, reminderB, memoryA, memoryB, goalA, goalB, convoA, convoB] = await Promise.all([
      prisma.reminder.create({ data: { userId: userA, text: `${MARKER} A reminder`, dueAt: new Date(), status: "scheduled" } }),
      prisma.reminder.create({ data: { userId: userB, text: `${MARKER} B reminder`, dueAt: new Date(), status: "scheduled" } }),
      prisma.memoryEntry.create({ data: { userId: userA, label: `${MARKER} A memory`, content: "A's fact" } }),
      prisma.memoryEntry.create({ data: { userId: userB, label: `${MARKER} B memory`, content: "B's fact" } }),
      prisma.goal.create({ data: { userId: userA, title: `${MARKER} A goal` } }),
      prisma.goal.create({ data: { userId: userB, title: `${MARKER} B goal` } }),
      prisma.conversation.create({ data: { userId: userA, title: `${MARKER} A convo` } }),
      prisma.conversation.create({ data: { userId: userB, title: `${MARKER} B convo` } }),
    ]);

    try {
      const [remindersForA, memoriesForA, goalsForA, convosForA] = await Promise.all([
        prisma.reminder.findMany({ where: { userId: userA, text: { startsWith: MARKER } } }),
        prisma.memoryEntry.findMany({ where: { userId: userA, label: { startsWith: MARKER } } }),
        prisma.goal.findMany({ where: { userId: userA, title: { startsWith: MARKER } } }),
        prisma.conversation.findMany({ where: { userId: userA, title: { startsWith: MARKER } } }),
      ]);

      assert.ok(remindersForA.every((r) => r.id !== reminderB.id), "user A's reminder query must never include user B's reminder");
      assert.ok(remindersForA.some((r) => r.id === reminderA.id));
      assert.ok(memoriesForA.every((m) => m.id !== memoryB.id), "user A's memory query must never include user B's memory");
      assert.ok(memoriesForA.some((m) => m.id === memoryA.id));
      assert.ok(goalsForA.every((g) => g.id !== goalB.id), "user A's goal query must never include user B's goal");
      assert.ok(goalsForA.some((g) => g.id === goalA.id));
      assert.ok(convosForA.every((c) => c.id !== convoB.id), "user A's conversation query must never include user B's conversation");
      assert.ok(convosForA.some((c) => c.id === convoA.id));
    } finally {
      await Promise.all([
        prisma.reminder.deleteMany({ where: { id: { in: [reminderA.id, reminderB.id] } } }),
        prisma.memoryEntry.deleteMany({ where: { id: { in: [memoryA.id, memoryB.id] } } }),
        prisma.goal.deleteMany({ where: { id: { in: [goalA.id, goalB.id] } } }),
        prisma.conversation.deleteMany({ where: { id: { in: [convoA.id, convoB.id] } } }),
      ]);
    }
  });

  t.test("AI tool ownership: user A's tools reject a real task id that belongs to user B", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    const toolsForA = createAiraTools(userA);

    const taskOwnedByB = await prisma.dailyTask.create({ data: { userId: userB, title: `${MARKER} B's private task`, date: new Date(), status: "todo" } });

    try {
      const completeResult = await callTool<{ ok: boolean }>(toolsForA.complete_task, { taskId: taskOwnedByB.id });
      assert.equal(completeResult.ok, false, "completing a task that belongs to another user must fail, not silently succeed");

      const stillOpen = await prisma.dailyTask.findUnique({ where: { id: taskOwnedByB.id } });
      assert.equal(stillOpen?.status, "todo", "the other user's task must be completely untouched by the rejected call");

      const dependenciesResult = await callTool<{ ok: boolean }>(toolsForA.get_task_dependencies, { taskId: taskOwnedByB.id });
      assert.equal(dependenciesResult.ok, false, "reading another user's task via its real id must also fail");
    } finally {
      await prisma.dailyTask.deleteMany({ where: { id: taskOwnedByB.id } });
    }
  });

  t.test("AI tool ownership: user A's tools never return user B's reminders/memories/goals", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();
    const toolsForA = createAiraTools(userA);

    const reminderB = await prisma.reminder.create({ data: { userId: userB, text: `${MARKER} B only reminder`, dueAt: new Date(), status: "scheduled" } });
    const memoryB = await prisma.memoryEntry.create({ data: { userId: userB, label: `${MARKER} B only memory`, content: "secret", pinned: true } });

    try {
      const reminders = await callTool<{ reminders: { id: number }[] }>(toolsForA.get_reminders, {});
      assert.ok(!reminders.reminders.some((r) => r.id === reminderB.id), "user A's get_reminders must never surface user B's reminder");

      const memories = await callTool<{ memories: { label: string }[] }>(toolsForA.search_memories, { query: "B only memory" });
      assert.ok(!memories.memories.some((m) => m.label === memoryB.label), "user A's search_memories must never surface user B's memory");
    } finally {
      await prisma.reminder.deleteMany({ where: { id: reminderB.id } });
      await prisma.memoryEntry.deleteMany({ where: { id: memoryB.id } });
    }
  });

  t.test("Settings PATCH-equivalent: updating user A's settings never touches user B's row", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();

    await prisma.settings.upsert({ where: { userId: userA }, update: {}, create: { userId: userA } });
    await prisma.settings.upsert({ where: { userId: userB }, update: {}, create: { userId: userB } });

    try {
      await prisma.settings.update({ where: { userId: userA }, data: { grade: `${MARKER} grade for A` } });
      const settingsB = await prisma.settings.findUnique({ where: { userId: userB } });
      assert.notEqual(settingsB?.grade, `${MARKER} grade for A`, "writing to user A's settings must never leak into user B's row");
    } finally {
      await prisma.settings.update({ where: { userId: userA }, data: { grade: null } }).catch(() => {});
    }
  });

  t.test("Phase 5 personalisation fields: isolated per user, same as every other Settings field", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();

    await prisma.settings.upsert({ where: { userId: userA }, update: {}, create: { userId: userA } });
    await prisma.settings.upsert({ where: { userId: userB }, update: {}, create: { userId: userB } });

    try {
      await prisma.settings.update({
        where: { userId: userA },
        data: { explanationStyle: "detailed", responseLength: "long", preferredLanguage: "Tamil", currentPriorities: `${MARKER} A's priorities` },
      });
      const settingsB = await prisma.settings.findUnique({ where: { userId: userB } });
      assert.notEqual(settingsB?.currentPriorities, `${MARKER} A's priorities`, "writing A's currentPriorities must never leak into B's row");
      assert.notEqual(settingsB?.explanationStyle, "detailed", "writing A's explanationStyle must never leak into B's row");

      const settingsA = await prisma.settings.findUnique({ where: { userId: userA } });
      assert.equal(settingsA?.explanationStyle, "detailed");
      assert.equal(settingsA?.currentPriorities, `${MARKER} A's priorities`);
    } finally {
      await prisma.settings.update({
        where: { userId: userA },
        data: { explanationStyle: null, responseLength: null, preferredLanguage: null, currentPriorities: null },
      }).catch(() => {});
    }
  });

  t.test("Phase 7 guest accounts: isGuest is isolated per user, and two users sharing a name still get distinct rows", async () => {
    const userA = testUserId();
    const userB = secondTestUserId();

    await prisma.settings.upsert({ where: { userId: userA }, update: {}, create: { userId: userA } });
    await prisma.settings.upsert({ where: { userId: userB }, update: {}, create: { userId: userB } });

    try {
      const SAME_NAME = `${MARKER} Guest Tester`;
      await prisma.settings.update({ where: { userId: userA }, data: { isGuest: true, userName: SAME_NAME } });
      await prisma.settings.update({ where: { userId: userB }, data: { isGuest: false, userName: SAME_NAME } });

      const [settingsA, settingsB] = await Promise.all([
        prisma.settings.findUnique({ where: { userId: userA } }),
        prisma.settings.findUnique({ where: { userId: userB } }),
      ]);

      assert.equal(settingsA?.isGuest, true, "A's own isGuest flag must be set");
      assert.equal(settingsB?.isGuest, false, "marking A as a guest must never flip B's isGuest flag");
      assert.equal(settingsA?.userName, SAME_NAME);
      assert.equal(settingsB?.userName, SAME_NAME);
      assert.notEqual(settingsA?.id, settingsB?.id, "same display name must still be two distinct Settings rows");
      assert.notEqual(userA, userB, "same display name must still be two distinct userIds");
    } finally {
      await prisma.settings.update({ where: { userId: userA }, data: { isGuest: false, userName: null } }).catch(() => {});
      await prisma.settings.update({ where: { userId: userB }, data: { userName: null } }).catch(() => {});
    }
  });
}
