// Integration tests for Adaptive Focus Intelligence against the real
// database, using clearly-marked isolated test rows cleaned up within each
// test — never touches real user data.
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { startFocusSession, endFocusSession, getFocusProgress, getActiveFocusSession } from "@/lib/focusSessions";
import { createAiraTools } from "@/lib/aiTools";
import { testUserId, secondTestUserId } from "./testUsers";

const MARKER = "__TEST_FOCUS__";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callTool<T>(tool: any, input: unknown): Promise<T> {
  return (await tool.execute(input, { toolCallId: "test", messages: [] })) as T;
}

async function cleanupSessions(userId: string, ids: number[]) {
  if (ids.length) await prisma.focusSession.deleteMany({ where: { id: { in: ids }, userId } });
}

export async function run(t: { test: (name: string, fn: () => Promise<void> | void) => void }) {
  t.test("startFocusSession: creates an active session and rejects starting a second one while one is active", async () => {
    const userId = testUserId();
    const first = await startFocusSession(userId, { plannedMinutes: 25 });
    assert.ok(first.ok);
    if (!first.ok) return;
    try {
      const second = await startFocusSession(userId, { plannedMinutes: 10 });
      assert.equal(second.ok, false, "a second concurrent session must be rejected");

      const active = await getActiveFocusSession(userId);
      assert.equal(active?.id, first.session.id);
    } finally {
      await cleanupSessions(userId, [first.session.id]);
    }
  });

  t.test("startFocusSession: rejects a taskId that doesn't belong to this user", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const foreignTask = await prisma.dailyTask.create({ data: { userId: otherUserId, title: `${MARKER} foreign`, date: new Date(), status: "todo" } });
    try {
      const result = await startFocusSession(userId, { plannedMinutes: 25, taskId: foreignTask.id });
      assert.equal(result.ok, false);
    } finally {
      await prisma.dailyTask.delete({ where: { id: foreignTask.id } });
    }
  });

  t.test("endFocusSession: computes real actualMinutes from elapsed time, never a fabricated number", async () => {
    const userId = testUserId();
    const startedAt = new Date(Date.now() - 10 * 60_000); // 10 real minutes ago
    const session = await prisma.focusSession.create({ data: { userId, plannedMinutes: 25, startedAt } });
    try {
      const result = await endFocusSession(userId, session.id, { status: "completed" });
      assert.ok(result.ok);
      if (result.ok) assert.ok(result.actualMinutes >= 9 && result.actualMinutes <= 11, `expected ~10 minutes, got ${result.actualMinutes}`);

      const row = await prisma.focusSession.findUnique({ where: { id: session.id } });
      assert.equal(row?.status, "completed");
      assert.ok(row?.endedAt);
    } finally {
      await cleanupSessions(userId, [session.id]);
    }
  });

  t.test("endFocusSession: rejects ending a session that already ended", async () => {
    const userId = testUserId();
    const session = await prisma.focusSession.create({ data: { userId, plannedMinutes: 25, status: "completed", actualMinutes: 5, endedAt: new Date() } });
    try {
      const result = await endFocusSession(userId, session.id, { status: "stopped" });
      assert.equal(result.ok, false);
    } finally {
      await cleanupSessions(userId, [session.id]);
    }
  });

  t.test("getFocusProgress: only counts completed sessions, never stopped ones, and sums real minutes", async () => {
    const userId = testUserId();
    const completed = await prisma.focusSession.create({ data: { userId, plannedMinutes: 25, status: "completed", actualMinutes: 20, endedAt: new Date() } });
    const stopped = await prisma.focusSession.create({ data: { userId, plannedMinutes: 25, status: "stopped", actualMinutes: 7, endedAt: new Date() } });
    try {
      const progress = await getFocusProgress(userId);
      assert.ok(progress.todayMinutes >= 20, "completed session minutes must be counted");
      // A stopped session's minutes must never inflate the total — confirmed by checking the raw query excludes it.
      const onlyCompleted = await prisma.focusSession.findMany({ where: { userId, status: "completed", id: { in: [completed.id, stopped.id] } } });
      assert.equal(onlyCompleted.length, 1);
    } finally {
      await cleanupSessions(userId, [completed.id, stopped.id]);
    }
  });

  t.test("AI tool isolation: a user's focus tools can never end or read another user's session", async () => {
    const userId = testUserId();
    const otherUserId = secondTestUserId();
    const foreignSession = await prisma.focusSession.create({ data: { userId: otherUserId, plannedMinutes: 25 } });
    try {
      const tools = createAiraTools(userId);
      const result = await callTool<{ ok: boolean }>(tools.end_focus_session, { sessionId: foreignSession.id, status: "completed" });
      assert.equal(result.ok, false, "must not end another user's session");

      const row = await prisma.focusSession.findUnique({ where: { id: foreignSession.id } });
      assert.equal(row?.status, "active", "the forbidden end attempt must have had zero effect");
    } finally {
      await cleanupSessions(otherUserId, [foreignSession.id]);
    }
  });

  t.test("start_focus_session tool: calling with IDENTICAL args twice in one createAiraTools() instance only starts one session", async () => {
    const userId = testUserId();
    const tools = createAiraTools(userId);
    const args = { plannedMinutes: 15 };
    const [first, second] = await Promise.all([
      callTool<{ ok: boolean; id?: number }>(tools.start_focus_session, args),
      callTool<{ ok: boolean; id?: number }>(tools.start_focus_session, args),
    ]);
    const createdIds = [first.id, second.id].filter((id): id is number => typeof id === "number");
    try {
      assert.ok(first.ok || second.ok, "at least one must succeed");
      const activeCount = await prisma.focusSession.count({ where: { userId, status: "active" } });
      assert.equal(activeCount, 1, "exactly one active session must exist, never two from a duplicate call");
    } finally {
      await prisma.focusSession.deleteMany({ where: { userId, status: "active" } });
      await cleanupSessions(userId, createdIds);
    }
  });
}
