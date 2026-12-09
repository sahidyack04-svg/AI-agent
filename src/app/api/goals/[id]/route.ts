import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

const STATUSES = ["active", "completed", "abandoned"] as const;
const PRIORITIES = ["high", "medium", "low"] as const;

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const goalId = Number(id);
    if (!goalId) return Response.json({ error: "invalid id" }, { status: 400 });

    const body = (await req.json()) as {
      title?: string;
      description?: string | null;
      status?: (typeof STATUSES)[number];
      priority?: (typeof PRIORITIES)[number];
      targetDate?: string | null;
    };

    const data: Record<string, unknown> = {};
    if (body.title?.trim()) data.title = body.title.trim();
    if (body.description !== undefined) data.description = body.description?.trim() || null;
    if (body.status && STATUSES.includes(body.status)) data.status = body.status;
    if (body.priority && PRIORITIES.includes(body.priority)) data.priority = body.priority;
    if (body.targetDate !== undefined) data.targetDate = body.targetDate ? new Date(body.targetDate) : null;

    const existing = await prisma.goal.findFirst({ where: { id: goalId, userId } });
    if (!existing) return Response.json({ error: "Goal not found" }, { status: 404 });

    const goal = await prisma.goal.update({ where: { id: goalId }, data });
    return Response.json({ goal });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const goalId = Number(id);
    if (!goalId) return Response.json({ error: "invalid id" }, { status: 400 });

    const existing = await prisma.goal.findFirst({ where: { id: goalId, userId } });
    if (!existing) return Response.json({ error: "Goal not found" }, { status: 404 });

    // Milestone rows cascade with the goal, but tasks linked to them must be
    // unlinked first — deleting a milestone must never delete the user's real
    // tasks, and a dangling milestoneId would otherwise violate the FK.
    const milestoneIds = (await prisma.milestone.findMany({ where: { goalId }, select: { id: true } })).map((m) => m.id);
    if (milestoneIds.length) {
      await prisma.dailyTask.updateMany({ where: { milestoneId: { in: milestoneIds } }, data: { milestoneId: null } });
    }
    await prisma.dailyTask.updateMany({ where: { goalId }, data: { goalId: null } });
    await prisma.goal.delete({ where: { id: goalId } });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
