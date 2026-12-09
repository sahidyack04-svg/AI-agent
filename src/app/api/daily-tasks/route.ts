import { prisma } from "@/lib/db";
import { localDateKey, parseDateKey } from "@/lib/dateKey";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { recordQualifyingActivity } from "@/lib/streaks";
import { awardLeaderboardPoints } from "@/lib/leaderboard";

const CATEGORIES = ["study", "assignment", "reading", "personal", "other"] as const;
const PRIORITIES = ["high", "medium", "low"] as const;
const STATUSES = ["todo", "in_progress", "completed", "postponed"] as const;

type TaskInput = {
  title: string;
  description?: string | null;
  category?: (typeof CATEGORIES)[number];
  priority?: (typeof PRIORITIES)[number];
  dueTime?: string | null;
  estimatedMinutes?: number | null;
};

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const dateKey = searchParams.get("date") ?? localDateKey();
    const date = parseDateKey(dateKey);

    const tasks = await prisma.dailyTask.findMany({
      where: { userId, date },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    });
    return Response.json(tasks);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as { tasks?: TaskInput[]; date?: string } & TaskInput;

    const dateKey = body.date ?? localDateKey();
    const date = parseDateKey(dateKey);

    const inputs: TaskInput[] = Array.isArray(body.tasks) ? body.tasks : [body];
    const cleaned = inputs
      .map((t) => ({
        title: (t.title ?? "").trim(),
        description: t.description?.trim() || null,
        category: CATEGORIES.includes(t.category as never) ? t.category! : ("other" as const),
        priority: PRIORITIES.includes(t.priority as never) ? t.priority! : ("medium" as const),
        dueTime: t.dueTime && /^\d{1,2}:\d{2}$/.test(t.dueTime) ? t.dueTime : null,
        estimatedMinutes: typeof t.estimatedMinutes === "number" && t.estimatedMinutes > 0 ? Math.round(t.estimatedMinutes) : null,
      }))
      .filter((t) => t.title.length > 0);

    if (cleaned.length === 0) {
      return Response.json({ error: "At least one task title is required" }, { status: 400 });
    }

    const existingMax = await prisma.dailyTask.aggregate({ where: { userId, date }, _max: { order: true } });
    let nextOrder = (existingMax._max.order ?? -1) + 1;

    const created = await prisma.$transaction(
      cleaned.map((t) =>
        prisma.dailyTask.create({
          data: { ...t, userId, date, order: nextOrder++ },
        }),
      ),
      // Neon's serverless driver can take longer than Prisma's 5s default to
      // establish its first connection after the database has been idle
      // (auto-suspend on the free tier) — a generous one-time wait here avoids
      // a spurious failure on an otherwise-healthy request.
      { maxWait: 10_000, timeout: 20_000 },
    );

    return Response.json(Array.isArray(body.tasks) ? { tasks: created } : created[0]);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      id?: number;
      reorder?: { id: number; order: number }[];
      title?: string;
      description?: string | null;
      category?: (typeof CATEGORIES)[number];
      priority?: (typeof PRIORITIES)[number];
      dueTime?: string | null;
      estimatedMinutes?: number | null;
      status?: (typeof STATUSES)[number];
      dateKey?: string; // move to a different day (postpone)
    };

    if (Array.isArray(body.reorder)) {
      const ids = body.reorder.map((r) => r.id);
      const owned = await prisma.dailyTask.findMany({ where: { id: { in: ids }, userId }, select: { id: true } });
      const ownedIds = new Set(owned.map((t) => t.id));
      const reorder = body.reorder.filter((r) => ownedIds.has(r.id));
      await prisma.$transaction(
        reorder.map((r) => prisma.dailyTask.update({ where: { id: r.id }, data: { order: r.order } })),
        { maxWait: 10_000, timeout: 20_000 },
      );
      return Response.json({ ok: true });
    }

    if (!body.id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.dailyTask.findFirst({ where: { id: body.id, userId } });
    if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (typeof body.title === "string" && body.title.trim()) data.title = body.title.trim();
    if (body.description !== undefined) data.description = body.description?.trim() || null;
    if (body.category && CATEGORIES.includes(body.category)) data.category = body.category;
    if (body.priority && PRIORITIES.includes(body.priority)) data.priority = body.priority;
    if (body.dueTime !== undefined) data.dueTime = body.dueTime && /^\d{1,2}:\d{2}$/.test(body.dueTime) ? body.dueTime : null;
    if (body.estimatedMinutes !== undefined) {
      data.estimatedMinutes = typeof body.estimatedMinutes === "number" && body.estimatedMinutes > 0 ? Math.round(body.estimatedMinutes) : null;
    }
    if (body.status && STATUSES.includes(body.status)) {
      data.status = body.status;
      data.completedAt = body.status === "completed" ? new Date() : null;
    }
    if (body.dateKey) {
      data.date = parseDateKey(body.dateKey);
      data.status = "todo";
    }

    const task = await prisma.dailyTask.update({ where: { id: body.id }, data });

    // Streak/leaderboard: only a genuine completion counts, and only once
    // per task (the dedup keys are on the task's own id, so toggling status
    // back and forth never re-awards). Never reachable except through this
    // authenticated route — there is no client-callable "award me points" path.
    if (data.status === "completed" && existing.status !== "completed") {
      await recordQualifyingActivity(userId, "task");
      await awardLeaderboardPoints(userId, "task_completed", "DailyTask", task.id);
    }

    return Response.json(task);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) return Response.json({ error: "id is required" }, { status: 400 });

    const existing = await prisma.dailyTask.findFirst({ where: { id, userId } });
    if (!existing) return Response.json({ ok: true, alreadyDeleted: true });

    await prisma.dailyTask.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
