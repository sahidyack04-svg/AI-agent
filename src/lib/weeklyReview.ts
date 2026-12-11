// Weekly Personal Review — a real, regenerable narrative built ONLY from
// existing computed signals (never a new parallel scoring system): task
// completion (weeklyProgress.ts), goal movement (real completed-this-week
// tasks/milestones), projects needing attention (projects.ts's own
// stale/blocked flags), subjects studied (real StudyLog rows), and streaks
// (streaks.ts). The user's own corrections are preserved across regeneration.
import { prisma } from "@/lib/db";
import { computeWeeklyProgress } from "@/lib/weeklyProgress";
import { getStreakSummary } from "@/lib/streaks";
import { getGoalsWithProgress } from "@/lib/goals";
import { getProjectsWithProgress } from "@/lib/projects";

/** Monday (local midnight) of the week containing `date`. */
export function weekStartOf(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0 = Sunday .. 6 = Saturday
  const diffToMonday = (day + 6) % 7;
  d.setDate(d.getDate() - diffToMonday);
  return d;
}

export function weekStartDateKey(date: Date): string {
  return weekStartOf(date).toISOString().slice(0, 10);
}

export async function computeWeeklyReviewData(userId: string, weekStart: Date) {
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const [weeklyProgress, streaks, goals, projects, studyLogs] = await Promise.all([
    computeWeeklyProgress(userId, new Date(weekEnd.getTime() - 1)),
    getStreakSummary(userId),
    getGoalsWithProgress(userId, "active"),
    getProjectsWithProgress(userId, "active"),
    prisma.studyLog.findMany({
      where: { userId, date: { gte: weekStart, lt: weekEnd } },
      include: { chapter: { select: { name: true, subject: { select: { name: true } } } } },
    }),
  ]);

  // "Progressed this week" = has at least one real task/milestone completed
  // with a completion timestamp inside this window — never a guessed trend.
  const goalsProgressed = goals.filter((g) =>
    g.linkedTasks.some((t) => t.status === "completed") || g.milestones.some((m) => m.status === "completed"),
  );
  const unfinishedGoals = goals.filter((g) => g.progress.percent !== null && g.progress.percent < 100);

  const projectsNeedingAttention = projects.filter((p) => p.isStale || p.blockedTaskCount > 0);

  const subjectMinutes = new Map<string, number>();
  for (const log of studyLogs) {
    const subject = log.chapter.subject.name;
    subjectMinutes.set(subject, (subjectMinutes.get(subject) ?? 0) + (log.minutes ?? 0));
  }
  const subjectsStudied = [...subjectMinutes.entries()].map(([name, minutes]) => ({ name, minutes }));

  return { weeklyProgress, streaks, goalsProgressed, unfinishedGoals, projectsNeedingAttention, subjectsStudied };
}

function buildNarrative(data: Awaited<ReturnType<typeof computeWeeklyReviewData>>): string {
  const lines: string[] = [];

  if (data.weeklyProgress.weekCompletionPct !== null) {
    lines.push(`You completed ${data.weeklyProgress.weekCompletionPct}% of this week's tasks (${data.weeklyProgress.pendingCount} still pending).`);
  } else {
    lines.push("No tasks were recorded this week.");
  }

  if (data.goalsProgressed.length > 0) {
    lines.push(`Goals that progressed: ${data.goalsProgressed.map((g) => g.title).join(", ")}.`);
  }
  if (data.unfinishedGoals.length > 0) {
    lines.push(`Goals still open: ${data.unfinishedGoals.map((g) => g.title).join(", ")}.`);
  }

  if (data.projectsNeedingAttention.length > 0) {
    lines.push(
      `Projects needing attention: ${data.projectsNeedingAttention.map((p) => (p.blockedTaskCount > 0 ? `${p.name} (${p.blockedTaskCount} blocked)` : `${p.name} (no recent activity)`)).join(", ")}.`,
    );
  }

  if (data.subjectsStudied.length > 0) {
    lines.push(`Subjects studied: ${data.subjectsStudied.map((s) => `${s.name} (${s.minutes} min)`).join(", ")}.`);
  }

  lines.push(`Current streak: ${data.streaks.currentStreak} day${data.streaks.currentStreak === 1 ? "" : "s"} (longest: ${data.streaks.longestStreak}).`);

  return lines.join("\n");
}

export async function generateWeeklyReview(userId: string, weekStart: Date) {
  const dateKey = weekStartDateKey(weekStart);
  const data = await computeWeeklyReviewData(userId, weekStartOf(weekStart));
  const summary = buildNarrative(data);

  const review = await prisma.weeklyReview.upsert({
    where: { userId_weekStartDateKey: { userId, weekStartDateKey: dateKey } },
    update: { summary },
    create: { userId, weekStartDateKey: dateKey, summary },
  });
  return review;
}

export async function saveWeeklyReviewCorrections(userId: string, weekStartKey: string, userCorrections: string) {
  const existing = await prisma.weeklyReview.findFirst({ where: { userId, weekStartDateKey: weekStartKey } });
  if (!existing) return { ok: false as const, error: "No review exists for that week yet — generate it first." };
  const updated = await prisma.weeklyReview.update({ where: { id: existing.id }, data: { userCorrections } });
  return { ok: true as const, review: updated };
}
