// A unified view of real upcoming deadlines — tasks with a due time,
// scheduled reminders, and goal/milestone target dates. Never invents a
// deadline that isn't actually stored. Shared by the get_upcoming_deadlines
// AI tool and the Daily Briefing so the two never drift into two different
// answers for "what's coming up."
import { prisma } from "@/lib/db";

export async function getUpcomingDeadlines(userId: string, withinDays = 14) {
  const now = new Date();
  const horizon = new Date(now.getTime() + withinDays * 86_400_000);

  const [tasks, reminders, goals, milestones] = await Promise.all([
    prisma.dailyTask.findMany({
      where: { userId, status: { in: ["todo", "in_progress"] }, date: { lte: horizon } },
      select: { id: true, title: true, date: true, dueTime: true },
      take: 20,
    }),
    prisma.reminder.findMany({
      where: { userId, status: "scheduled", dueAt: { lte: horizon } },
      select: { id: true, text: true, dueAt: true },
      take: 20,
    }),
    prisma.goal.findMany({
      where: { userId, status: "active", targetDate: { not: null, lte: horizon } },
      select: { id: true, title: true, targetDate: true },
      take: 10,
    }),
    prisma.milestone.findMany({
      where: { userId, status: "pending", targetDate: { not: null, lte: horizon } },
      select: { id: true, title: true, targetDate: true, goal: { select: { title: true } } },
      take: 10,
    }),
  ]);

  return {
    tasks: tasks.map((t) => ({ id: t.id, title: t.title, date: t.date.toISOString().slice(0, 10), dueTime: t.dueTime })),
    reminders: reminders.map((r) => ({ id: r.id, text: r.text, dueAt: r.dueAt.toISOString() })),
    goals: goals.map((g) => ({ id: g.id, title: g.title, targetDate: g.targetDate?.toISOString().slice(0, 10) })),
    milestones: milestones.map((m) => ({ id: m.id, title: m.title, goalTitle: m.goal.title, targetDate: m.targetDate?.toISOString().slice(0, 10) })),
  };
}
