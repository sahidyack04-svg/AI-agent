import { prisma } from "@/lib/db";
import { localDateKey, parseDateKey } from "@/lib/dateKey";
import { compareCheckinResponse } from "@/lib/ollama";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

/**
 * Read-only comparison of the user's evening free-text answer against today's
 * open tasks. Never mutates task status itself — the caller applies confirmed
 * completions via the existing PATCH /api/daily-tasks, and carries unfinished
 * tasks forward via the existing POST /api/daily-tasks/carry-forward.
 */
export async function POST(req: Request) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }

  const body = (await req.json()) as { text?: string; date?: string };
  const text = body.text?.trim();
  if (!text) return Response.json({ error: "text is required" }, { status: 400 });

  const date = parseDateKey(body.date ?? localDateKey());
  const tasks = await prisma.dailyTask.findMany({
    where: { userId, date, status: { in: ["todo", "in_progress"] } },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });

  if (tasks.length === 0) {
    return Response.json({ confirmed: [], uncertain: [], notMentioned: [], summary: "" });
  }

  const comparison = await compareCheckinResponse(tasks.map((t) => ({ id: t.id, title: t.title })), text);
  if (!comparison) {
    return Response.json(
      { error: "AIRA couldn't reach the local AI model to compare your answer. You can still mark tasks complete manually below." },
      { status: 503 },
    );
  }

  const byId = new Map(tasks.map((t) => [t.id, t]));
  const confirmed: { id: number; title: string }[] = [];
  const uncertain: { id: number; title: string }[] = [];
  const notMentioned: { id: number; title: string }[] = [];

  for (const r of comparison.results) {
    const task = byId.get(r.taskId);
    if (!task) continue;
    const row = { id: task.id, title: task.title };
    if (r.status === "completed") confirmed.push(row);
    else if (r.status === "uncertain") uncertain.push(row);
    else notMentioned.push(row);
  }

  return Response.json({ confirmed, uncertain, notMentioned, summary: comparison.summary });
}
