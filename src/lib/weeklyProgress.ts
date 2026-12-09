import { prisma } from "@/lib/db";
import { addDays, localDateKey, startOfLocalDay } from "@/lib/dateKey";

export type DayStat = { dateKey: string; label: string; completed: number; total: number };

export type WeeklyProgress = {
  days: DayStat[]; // rolling 7-day window ending today
  weekCompletionPct: number | null; // null = no tasks existed this week (insufficient data, not 0%)
  previousWeekCompletionPct: number | null; // null = no tasks existed in the prior week
  changePct: number | null; // null unless BOTH weeks have real data to compare
  pendingCount: number; // still-open tasks across this week's window
  subjects: { name: string; pct: number }[]; // current real completion — see note below
  subjectHistoryNote: string; // honest disclosure: no week-over-week subject comparison is possible yet
};

type TaskLike = { date: Date; status: string };

/** Pure — given a flat list of {date, status} tasks and the week's start,
 * buckets them into 7 day-by-day stats. No DB access, so this is directly
 * unit-testable for date-boundary correctness (month/year rollover). */
export function bucketByDay(tasks: TaskLike[], weekStart: Date): DayStat[] {
  const days: DayStat[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i);
    const key = localDateKey(d);
    const dayTasks = tasks.filter((t) => localDateKey(t.date) === key);
    days.push({
      dateKey: key,
      label: d.toLocaleDateString(undefined, { weekday: "short" }),
      completed: dayTasks.filter((t) => t.status === "completed").length,
      total: dayTasks.length,
    });
  }
  return days;
}

/** Pure — completion percentage, or null if there's nothing to measure
 * (distinguished from a real 0%, per the "missing data vs zero progress"
 * requirement). */
export function completionPct(tasks: TaskLike[]): number | null {
  if (tasks.length === 0) return null;
  return Math.round((tasks.filter((t) => t.status === "completed").length / tasks.length) * 100);
}

export async function computeWeeklyProgress(userId: string, now: Date = new Date()): Promise<WeeklyProgress> {
  const todayStart = startOfLocalDay(now);
  const weekStart = addDays(todayStart, -6); // 7-day rolling window including today
  const prevWeekStart = addDays(weekStart, -7);

  const [thisWeekTasks, prevWeekTasks] = await Promise.all([
    prisma.dailyTask.findMany({ where: { userId, date: { gte: weekStart, lte: todayStart } }, select: { date: true, status: true } }),
    prisma.dailyTask.findMany({ where: { userId, date: { gte: prevWeekStart, lt: weekStart } }, select: { date: true, status: true } }),
  ]);

  const days = bucketByDay(thisWeekTasks, weekStart);
  const weekCompletionPct = completionPct(thisWeekTasks);
  const previousWeekCompletionPct = completionPct(prevWeekTasks);
  const changePct =
    weekCompletionPct !== null && previousWeekCompletionPct !== null ? weekCompletionPct - previousWeekCompletionPct : null;
  const pendingCount = thisWeekTasks.filter((t) => t.status !== "completed").length;

  // Current real per-subject completion — but NOT a week-over-week subject
  // comparison: Chapter has no completion timestamp recorded anywhere, so
  // there is no historical snapshot to compare against. Showing a fake delta
  // here would violate "distinguish missing data from zero progress", so we
  // show today's real number and say plainly why there's no trend yet.
  const subjectRows = await prisma.subject.findMany({
    where: { userId, confirmed: true },
    include: { chapters: { select: { status: true } } },
  });
  const subjects = subjectRows
    .filter((s) => s.chapters.length > 0)
    .map((s) => ({
      name: s.name,
      pct: Math.round((s.chapters.filter((c) => c.status === "completed").length / s.chapters.length) * 100),
    }));

  return {
    days,
    weekCompletionPct,
    previousWeekCompletionPct,
    changePct,
    pendingCount,
    subjects,
    subjectHistoryNote:
      "Subject completion is shown as of today only — week-over-week subject comparison isn't available yet because chapter completion dates aren't recorded.",
  };
}
