import { prisma } from "@/lib/db";
import { getGoalsWithProgress } from "@/lib/goals";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

const CATEGORIES = ["academic", "skill", "project", "personal", "other"] as const;
const PRIORITIES = ["high", "medium", "low"] as const;

export async function GET(req: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") ?? undefined;
    const goals = await getGoalsWithProgress(userId, status);
    return Response.json({ goals });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = (await req.json()) as {
      title?: string;
      description?: string;
      category?: (typeof CATEGORIES)[number];
      targetDate?: string; // YYYY-MM-DD
      priority?: (typeof PRIORITIES)[number];
      milestones?: { title: string; description?: string; targetDate?: string }[];
    };

    const title = body.title?.trim();
    if (!title) return Response.json({ error: "title is required" }, { status: 400 });

    const goal = await prisma.goal.create({
      data: {
        userId,
        title,
        description: body.description?.trim() || null,
        category: CATEGORIES.includes(body.category as (typeof CATEGORIES)[number]) ? body.category! : "other",
        priority: PRIORITIES.includes(body.priority as (typeof PRIORITIES)[number]) ? body.priority! : "medium",
        targetDate: body.targetDate ? new Date(body.targetDate) : null,
        milestones: body.milestones?.length
          ? {
              create: body.milestones.map((m, i) => ({
                userId,
                title: m.title,
                description: m.description ?? null,
                targetDate: m.targetDate ? new Date(m.targetDate) : null,
                order: i,
              })),
            }
          : undefined,
      },
      include: { milestones: true },
    });

    return Response.json({ goal });
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}
