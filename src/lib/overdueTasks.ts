import { prisma } from "@/lib/db";
import { addDays, localDateKey, startOfLocalDay } from "@/lib/dateKey";

export type OverdueTask = {
  id: number;
  title: string;
  category: string;
  priority: string;
  status: string;
  date: Date;
  daysOverdue: number;
};

/** Pure — whole-day difference between "today" and a task's planned date,
 * always >= 1 for a genuinely overdue task. Exported separately so date-
 * boundary behavior (midnight, month/year rollover) is unit-testable without
 * touching the database. */
export function daysOverdue(taskDate: Date, now: Date = new Date()): number {
  const todayStart = startOfLocalDay(now);
  const taskStart = startOfLocalDay(taskDate);
  return Math.round((todayStart.getTime() - taskStart.getTime()) / 86_400_000);
}

/**
 * Tasks still open (todo/in_progress — never "postponed", which is an
 * explicit user choice to set aside, not an oversight) whose planned date is
 * strictly before today. Never auto-completes or auto-moves anything — purely
 * a read, same "propose, caller applies" contract as suggestOrder/checkin.
 */
export async function getOverdueTasks(userId: string, now: Date = new Date()): Promise<OverdueTask[]> {
  const todayStart = startOfLocalDay(now);
  const tasks = await prisma.dailyTask.findMany({
    where: { userId, date: { lt: todayStart }, status: { in: ["todo", "in_progress"] } },
    orderBy: { date: "asc" },
  });
  return tasks.map((t) => ({
    id: t.id,
    title: t.title,
    category: t.category,
    priority: t.priority,
    status: t.status,
    date: t.date,
    daysOverdue: daysOverdue(t.date, now),
  }));
}

export { addDays, localDateKey };
