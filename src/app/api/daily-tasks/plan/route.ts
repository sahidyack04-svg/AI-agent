import { prisma } from "@/lib/db";
import { localDateKey, parseDateKey } from "@/lib/dateKey";
import { proposeDailyPlan } from "@/lib/dailyPlanning";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

/** Read-only — proposes a time-budgeted schedule for today's open tasks.
 * Never mutates anything; the caller must show this as a proposal and only
 * apply it (e.g. via task reordering) after explicit user confirmation. */
export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const minutes = Number(searchParams.get("minutes") ?? 0);
    const date = parseDateKey(searchParams.get("date") ?? localDateKey());

    const tasks = await prisma.dailyTask.findMany({
      where: { userId, date, status: { in: ["todo", "in_progress"] } },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    });

    const now = new Date();
    const nowMinuteOfDay = now.getHours() * 60 + now.getMinutes();

    const plan = proposeDailyPlan(
      tasks.map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueTime: t.dueTime, estimatedMinutes: t.estimatedMinutes })),
      minutes,
      nowMinuteOfDay,
    );

    return Response.json(plan);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
