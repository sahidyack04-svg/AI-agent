import { prisma } from "@/lib/db";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";
import { recordQualifyingActivity } from "@/lib/streaks";
import { awardLeaderboardPoints } from "@/lib/leaderboard";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const goalId = Number(id);
    if (!goalId) return Response.json({ error: "invalid goal id" }, { status: 400 });

    const goal = await prisma.goal.findFirst({ where: { id: goalId, userId } });
    if (!goal) return Response.json({ error: "Goal not found" }, { status: 404 });

    const body = (await req.json()) as { title?: string; description?: string; targetDate?: string };
    const title = body.title?.trim();
    if (!title) return Response.json({ error: "title is required" }, { status: 400 });

    const existingMax = await prisma.milestone.aggregate({ where: { goalId }, _max: { order: true } });
    const milestone = await prisma.milestone.create({
      data: {
        userId,
        goalId,
        title,
        description: body.description?.trim() || null,
        targetDate: body.targetDate ? new Date(body.targetDate) : null,
        order: (existingMax._max.order ?? -1) + 1,
      },
    });

    return Response.json({ milestone });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId();
    const { id } = await params;
    const goalId = Number(id);
    const body = (await req.json()) as { milestoneId?: number; status?: "pending" | "completed"; title?: string };
    if (!body.milestoneId) return Response.json({ error: "milestoneId is required" }, { status: 400 });

    const milestone = await prisma.milestone.findFirst({ where: { id: body.milestoneId, userId } });
    if (!milestone || milestone.goalId !== goalId) return Response.json({ error: "Milestone not found for this goal" }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (body.status === "pending" || body.status === "completed") data.status = body.status;
    if (body.title?.trim()) data.title = body.title.trim();

    const updated = await prisma.milestone.update({ where: { id: body.milestoneId }, data });

    if (data.status === "completed" && milestone.status !== "completed") {
      await recordQualifyingActivity(userId, "milestone");
      await awardLeaderboardPoints(userId, "goal_completed", "Milestone", updated.id);
    }

    return Response.json({ milestone: updated });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
