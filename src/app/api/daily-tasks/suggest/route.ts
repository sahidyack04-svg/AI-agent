import { prisma } from "@/lib/db";
import { localDateKey, parseDateKey } from "@/lib/dateKey";
import { suggestOrder } from "@/lib/dailyPlanning";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

/** Read-only — returns a proposed order the client must show for explicit
 * accept/edit/reject. Never mutates stored task order itself. */
export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const date = parseDateKey(searchParams.get("date") ?? localDateKey());

    const tasks = await prisma.dailyTask.findMany({
      where: { userId, date, status: { in: ["todo", "in_progress"] } },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    });

    const suggestion = suggestOrder(
      tasks.map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueTime: t.dueTime, estimatedMinutes: t.estimatedMinutes })),
    );

    return Response.json(suggestion);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
