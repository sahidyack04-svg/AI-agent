// Adaptive Focus Intelligence — real timed sessions, never a guilt-based
// streak mechanic. One active session per user at a time (a second "start"
// while one is already running is rejected, not silently stacked).
import { prisma } from "@/lib/db";
import { recordQualifyingActivity } from "@/lib/streaks";
import { awardLeaderboardPoints } from "@/lib/leaderboard";

export const FOCUS_STATUSES = ["active", "completed", "stopped"] as const;
export type FocusStatus = (typeof FOCUS_STATUSES)[number];

// A session shorter than this never earns a streak/leaderboard credit — not
// a penalty, just the same "real qualifying activity" bar every other
// credited action in this app already uses.
const MIN_QUALIFYING_MINUTES = 5;
const BREAK_SUGGESTION_THRESHOLD_MINUTES = 50;

export async function getActiveFocusSession(userId: string) {
  return prisma.focusSession.findFirst({ where: { userId, status: "active" } });
}

export async function startFocusSession(
  userId: string,
  input: { plannedMinutes: number; taskId?: number; projectTaskId?: number },
): Promise<{ ok: true; session: { id: number; plannedMinutes: number; suggestBreakAfterMinutes: number | null } } | { ok: false; error: string }> {
  const existing = await getActiveFocusSession(userId);
  if (existing) return { ok: false, error: "A focus session is already active — end it before starting a new one." };

  if (input.taskId) {
    const task = await prisma.dailyTask.findFirst({ where: { id: input.taskId, userId } });
    if (!task) return { ok: false, error: "No task with that id exists." };
  }
  if (input.projectTaskId) {
    const task = await prisma.projectTask.findFirst({ where: { id: input.projectTaskId, userId } });
    if (!task) return { ok: false, error: "No project task with that id exists." };
  }

  const session = await prisma.focusSession.create({
    data: { userId, plannedMinutes: input.plannedMinutes, taskId: input.taskId ?? null, projectTaskId: input.projectTaskId ?? null },
  });
  return {
    ok: true,
    session: {
      id: session.id,
      plannedMinutes: session.plannedMinutes,
      suggestBreakAfterMinutes: input.plannedMinutes > BREAK_SUGGESTION_THRESHOLD_MINUTES ? BREAK_SUGGESTION_THRESHOLD_MINUTES : null,
    },
  };
}

export async function endFocusSession(
  userId: string,
  sessionId: number,
  input: { status: "completed" | "stopped"; distractionNotes?: string },
): Promise<{ ok: true; actualMinutes: number } | { ok: false; error: string }> {
  const session = await prisma.focusSession.findFirst({ where: { id: sessionId, userId } });
  if (!session) return { ok: false, error: "No focus session with that id exists." };
  if (session.status !== "active") return { ok: false, error: "This session has already ended." };

  const endedAt = new Date();
  const actualMinutes = Math.max(0, Math.round((endedAt.getTime() - session.startedAt.getTime()) / 60000));

  await prisma.focusSession.update({
    where: { id: sessionId },
    data: { status: input.status, actualMinutes, endedAt, distractionNotes: input.distractionNotes ?? null },
  });

  if (input.status === "completed" && actualMinutes >= MIN_QUALIFYING_MINUTES) {
    await recordQualifyingActivity(userId, "study_log");
    await awardLeaderboardPoints(userId, "study_session", "FocusSession", sessionId);
  }

  return { ok: true, actualMinutes };
}

export async function getFocusHistory(userId: string, limit = 20) {
  return prisma.focusSession.findMany({
    where: { userId, status: { not: "active" } },
    orderBy: { startedAt: "desc" },
    take: limit,
    include: { task: { select: { title: true } }, projectTask: { select: { title: true } } },
  });
}

/** Real totals only — no judgment, no "you should have done more" language anywhere here. */
export async function getFocusProgress(userId: string) {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - 6);

  const [todaySessions, weekSessions] = await Promise.all([
    prisma.focusSession.findMany({ where: { userId, status: "completed", endedAt: { gte: todayStart } }, select: { actualMinutes: true } }),
    prisma.focusSession.findMany({ where: { userId, status: "completed", endedAt: { gte: weekStart } }, select: { actualMinutes: true } }),
  ]);

  const sum = (rows: { actualMinutes: number | null }[]) => rows.reduce((s, r) => s + (r.actualMinutes ?? 0), 0);

  return {
    todayMinutes: sum(todaySessions),
    todaySessionCount: todaySessions.length,
    weekMinutes: sum(weekSessions),
    weekSessionCount: weekSessions.length,
    averageSessionMinutes: weekSessions.length > 0 ? Math.round(sum(weekSessions) / weekSessions.length) : null,
  };
}
