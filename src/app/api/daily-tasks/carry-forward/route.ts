import { prisma } from "@/lib/db";
import { addDays, localDateKey, parseDateKey } from "@/lib/dateKey";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

/**
 * Copies yesterday's (or a given date's) still-incomplete tasks into today as
 * new rows — it never mutates or deletes the originals, so task history stays
 * intact. Only called when the user explicitly opts in from the dashboard.
 */
export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json().catch(() => ({}))) as { fromDateKey?: string; toDateKey?: string };

    const toDate = parseDateKey(body.toDateKey ?? localDateKey());
    const fromDate = body.fromDateKey ? parseDateKey(body.fromDateKey) : addDays(toDate, -1);

    const pending = await prisma.dailyTask.findMany({
      where: { userId, date: fromDate, status: { in: ["todo", "in_progress"] } },
    });

    if (pending.length === 0) return Response.json({ created: [] });

    const existingMax = await prisma.dailyTask.aggregate({ where: { userId, date: toDate }, _max: { order: true } });
    let nextOrder = (existingMax._max.order ?? -1) + 1;

    const created = await prisma.$transaction(
      pending.map((t) =>
        prisma.dailyTask.create({
          data: {
            userId,
            date: toDate,
            title: t.title,
            description: t.description,
            category: t.category,
            priority: t.priority,
            dueTime: t.dueTime,
            estimatedMinutes: t.estimatedMinutes,
            status: "todo",
            order: nextOrder++,
            source: "carried_forward",
            carriedFromDate: fromDate,
          },
        }),
      ),
      // Neon's serverless driver can take longer than Prisma's 5s default to
      // establish its first connection after the database has been idle.
      { maxWait: 10_000, timeout: 20_000 },
    );

    return Response.json({ created });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

/** Lists how many incomplete tasks exist on the most recent prior day with any
 * tasks, so the dashboard can offer "carry forward" without the user hunting. */
export async function GET() {
  try {
    const userId = await requireUserId();
    const toDate = parseDateKey(localDateKey());
    const lastDay = await prisma.dailyTask.findFirst({
      where: { userId, date: { lt: toDate } },
      orderBy: { date: "desc" },
      select: { date: true },
    });
    if (!lastDay) return Response.json({ fromDateKey: null, pendingCount: 0 });

    const pendingCount = await prisma.dailyTask.count({
      where: { userId, date: lastDay.date, status: { in: ["todo", "in_progress"] } },
    });

    return Response.json({ fromDateKey: localDateKey(lastDay.date), pendingCount });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
