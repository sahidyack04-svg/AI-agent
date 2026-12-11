import { prisma } from "@/lib/db";
import { userDateKey } from "@/lib/dateKey";

export type LeaderboardEventKind = "task_completed" | "study_session" | "learning_activity" | "goal_completed";
export type LeaderboardSourceType = "DailyTask" | "StudyLog" | "Milestone" | "Assessment" | "FocusSession";

// The ONE place point values are decided — configurable here, documented in
// the Phase 8 final report. Changing a value only affects events awarded
// AFTER the change; past LeaderboardEvent rows keep whatever points they
// were actually given (never retroactively rewritten).
export const LEADERBOARD_POINTS: Record<LeaderboardEventKind, number> = {
  task_completed: 10,
  study_session: 15,
  learning_activity: 10,
  goal_completed: 20,
};

// Anti-farming guard: completing N trivial tasks a day for infinite points
// is the one abuse the (sourceType, sourceId) dedup constraint can't catch
// by itself (each new task has a genuinely new id). Capping how many
// events of the SAME kind count per person per local day bounds the
// incentive without trying to judge "effort," which this system can't do.
const MAX_EVENTS_PER_KIND_PER_DAY = 5;

/**
 * Awards points for one genuine completion event — called ONLY from
 * server-side completion routes after a real mutation succeeds, never from
 * a route the frontend can call directly (no client-supplied kind/points
 * are ever accepted). The (sourceType, sourceId) unique constraint means
 * the exact same completed row can only ever be awarded once, no matter how
 * many times this is called for it (retry, re-sync, status flapping).
 */
export async function awardLeaderboardPoints(
  userId: string,
  kind: LeaderboardEventKind,
  sourceType: LeaderboardSourceType,
  sourceId: number,
): Promise<void> {
  const existing = await prisma.leaderboardEvent.findUnique({ where: { sourceType_sourceId: { sourceType, sourceId } } });
  if (existing) return; // already awarded for this exact completion — not an error, just a no-op

  const settings = await prisma.settings.findUnique({ where: { userId }, select: { timezone: true } });
  const dateKey = userDateKey(new Date(), settings?.timezone);

  const todayCountOfKind = await prisma.leaderboardEvent.count({ where: { userId, kind, dateKey } });
  if (todayCountOfKind >= MAX_EVENTS_PER_KIND_PER_DAY) return; // daily cap reached for this activity kind — no points, no error

  await prisma.leaderboardEvent.create({
    data: { userId, kind, points: LEADERBOARD_POINTS[kind], sourceType, sourceId, dateKey },
  });
}

export type LeaderboardPeriod = "weekly" | "monthly" | "all_time";

function periodStartDateKey(period: LeaderboardPeriod, now: Date): string | null {
  if (period === "all_time") return null;
  const start = new Date(now);
  if (period === "weekly") {
    start.setDate(start.getDate() - 7);
  } else {
    start.setDate(start.getDate() - 30);
  }
  return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
}

export type LeaderboardRow = { userId: string; displayName: string; points: number };

/**
 * Only members who opted in (Settings.leaderboardOptIn) ever appear here —
 * their email, tasks, conversations, memories and academic records are
 * never read or exposed, just their display name and a points total summed
 * from real LeaderboardEvent rows. An empty result (too few opted-in
 * members) is returned as an empty array, never backfilled with invented
 * participants.
 */
export async function getLeaderboard(period: LeaderboardPeriod, limit = 20): Promise<LeaderboardRow[]> {
  const sinceKey = periodStartDateKey(period, new Date());

  const optedIn = await prisma.settings.findMany({
    where: { leaderboardOptIn: true },
    select: { userId: true, userName: true },
  });
  if (optedIn.length === 0) return [];

  const optedInIds = optedIn.map((s) => s.userId);
  const nameByUserId = new Map(optedIn.map((s) => [s.userId, s.userName?.trim() || "AIRA member"]));

  const grouped = await prisma.leaderboardEvent.groupBy({
    by: ["userId"],
    where: { userId: { in: optedInIds }, ...(sinceKey ? { dateKey: { gte: sinceKey } } : {}) },
    _sum: { points: true },
  });

  return grouped
    .map((g) => ({ userId: g.userId, displayName: nameByUserId.get(g.userId) ?? "AIRA member", points: g._sum.points ?? 0 }))
    .sort((a, b) => b.points - a.points)
    .slice(0, limit);
}
